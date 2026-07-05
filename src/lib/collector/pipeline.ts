/**
 * 采集管道：爬虫 → LLM 分析 → 入库
 *
 * 主流程:
 * 1. 并行运行所有爬虫
 * 2. 对每条新信息调用 LLM 做摘要/分类/评分
 * 3. 过滤低相关性/噪音信息
 * 4. 写入数据库
 */

import { db, schema } from "@/lib/db";
import { analyzeArticle } from "@/lib/llm/client";
import { GasgooCrawler, PatentCrawler } from "@/lib/crawlers";
import { eq } from "drizzle-orm";
import type { BaseCrawler, CrawledItem } from "@/lib/crawlers/base";

interface CollectResult {
  source: string;
  status: "success" | "failed" | "partial";
  itemsCollected: number;
  itemsNew: number;
  errorMessage?: string;
}

// LLM 并发数（可通过环境变量调整）
const LLM_CONCURRENCY = parseInt(process.env.LLM_CONCURRENCY || "5", 10);

function getWeekNumber(date: Date = new Date()): string {
  const year = date.getFullYear();
  const start = new Date(year, 0, 1);
  const days = Math.floor((date.getTime() - start.getTime()) / 86400000);
  const week = Math.ceil((days + start.getDay() + 1) / 7);
  return `${year}-W${String(week).padStart(2, "0")}`;
}

/** 并发处理：分批并行调用 LLM，每批 LLM_CONCURRENCY 条 */
async function processBatch(items: CrawledItem[], source: string): Promise<number> {
  let itemsNew = 0;

  for (let i = 0; i < items.length; i += LLM_CONCURRENCY) {
    const batch = items.slice(i, i + LLM_CONCURRENCY);

    const results = await Promise.allSettled(
      batch.map(async (item) => {
        console.log(`[Pipeline] LLM 分析: ${item.title.slice(0, 50)}`);
        const analysis = await analyzeArticle(item.title, item.rawContent);

        // 过滤不相关内容
        if (!analysis.keep || analysis.relevanceScore < 3) {
          console.log(
            `[Pipeline] 跳过低相关性: ${item.title.slice(0, 50)} (score: ${analysis.relevanceScore})`
          );
          return false;
        }

        // 入库
        await db.insert(schema.articles).values({
          title: item.title,
          url: item.url,
          source,
          author: item.author || null,
          summary: analysis.summary,
          category: analysis.category,
          tags: JSON.stringify(analysis.tags),
          keyPoints: JSON.stringify(analysis.keyPoints),
          relevanceScore: analysis.relevanceScore,
          publishedAt: item.publishedAt || new Date().toISOString(),
          collectedAt: new Date().toISOString(),
          weekNumber: getWeekNumber(),
          rawContent: item.rawContent,
        });
        return true;
      })
    );

    for (const r of results) {
      if (r.status === "fulfilled" && r.value) itemsNew++;
      if (r.status === "rejected") {
        console.warn(`[Pipeline] LLM 分析失败:`, r.reason);
      }
    }
  }

  return itemsNew;
}

async function runCrawler(crawler: BaseCrawler): Promise<CollectResult> {
  const startTime = Date.now();
  console.log(`[Pipeline] 开始采集: ${crawler.name}`);

  try {
    const items = await crawler.collect(db, 2);

    const itemsNew = await processBatch(items, crawler.source);

    // 记录采集日志
    await db.insert(schema.crawlerLogs).values({
      source: crawler.source,
      status: "success",
      itemsCollected: items.length,
      itemsNew,
    });

    const duration = ((Date.now() - startTime) / 1000).toFixed(1);
    console.log(
      `[Pipeline] ${crawler.name} 完成: 采集 ${items.length} 条, 新增 ${itemsNew} 条, 耗时 ${duration}s`
    );

    return {
      source: crawler.source,
      status: "success",
      itemsCollected: items.length,
      itemsNew,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[Pipeline] ${crawler.name} 失败:`, message);

    await db.insert(schema.crawlerLogs).values({
      source: crawler.source,
      status: "failed",
      itemsCollected: 0,
      itemsNew: 0,
      errorMessage: message,
    });

    return {
      source: crawler.source,
      status: "failed",
      itemsCollected: 0,
      itemsNew: 0,
      errorMessage: message,
    };
  }
}

export async function runAllCrawlers(): Promise<CollectResult[]> {
  const crawlers: BaseCrawler[] = [new GasgooCrawler(), new PatentCrawler()];

  // 并行执行（也可以串行避免请求频率过高）
  const results = await Promise.all(crawlers.map((c) => runCrawler(c)));

  console.log("[Pipeline] 全部采集完成");
  return results;
}

export async function getWeeklyArticles(weekNumber?: string) {
  const wn = weekNumber || getWeekNumber();

  return db
    .select()
    .from(schema.articles)
    .where(eq(schema.articles.weekNumber, wn))
    .orderBy(schema.articles.relevanceScore)
    .all();
}

export async function getAllWeekNumbers() {
  const result = db
    .selectDistinct({ weekNumber: schema.articles.weekNumber })
    .from(schema.articles)
    .orderBy(schema.articles.weekNumber)
    .all();

  return result.map((r) => r.weekNumber).filter(Boolean) as string[];
}
