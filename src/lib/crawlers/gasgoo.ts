/**
 * 盖世汽车 RSS 爬虫
 *
 * 利用盖世汽车官方 RSS 接口抓取结构化信息。
 * RSS 地址: https://auto.gasgoo.com/Rss/ClassRss.aspx?ClassId=<id>
 *
 * 频道列表（ClassId）:
 *   新技术: 409   智能网联: 601   新能源: 501
 *   行业: 108     盖世原创: -1    供应链: 103
 *   新车: 107     车企: 109       销量: 110
 *   上市公司: 901
 *
 * 控制器研发部重点关注: 新技术(409)、智能网联(601)、新能源(501)、行业(108)
 */

import Parser from "rss-parser";
import { eq } from "drizzle-orm";
import type { BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import { BaseCrawler, type CrawledItem } from "./base";
import { db as dbInstance, schema } from "@/lib/db";
import type * as dbSchema from "@/lib/db/schema";

type CustomFeed = { title: string; description: string; link: string };
type CustomItem = {
  title: string;
  link: string;
  pubDate: string;
  content: string;
  author: string;
};

const parser = new Parser<CustomFeed, CustomItem>();

// ==================== 全部 RSS 频道（参考） ====================
// 在这里可以查看所有可用频道，通过 ACTIVE_CHANNELS 控制实际爬取哪些

const ALL_CHANNELS: Record<string, number> = {
  新车: 107,
  行业: 108, // 行业政策、趋势、进出口等
  车企: 109, // 车企动态、人事变动、投资扩建
  销量: 110, // 销量分析报道
  供应链: 103, // 供应商企业动态、采供情况
  新技术: 409, // ★ 技术研究成果、未来趋势
  智能网联: 601, // 智能化、网联化（内容较泛，与我们目标有偏差）
  新能源: 501, // ★ 新能源汽车技术、三电系统
  上市公司: 901, // 上市公司热点、财报分析
  盖世原创: -1, // ★ 盖世原创深度报道
};

// ==================== 实际爬取频道（按需勾选） ====================
// 注释掉不想爬的频道即可

const ACTIVE_CHANNEL_NAMES: string[] = [
  "新技术", // ClassId=409  半导体、传感器、域控制器等
  // "新能源", // ClassId=501  电池、电驱、充电、功率器件
  "行业", // ClassId=108  政策法规、行业趋势
  "盖世原创", // ClassId=-1   盖世原创深度报道
  // "智能网联",     // ClassId=601  内容偏泛，与控制器研发偏差较大
  "供应链", // ClassId=103  供应商动态，相关性中等
  // "车企",         // ClassId=109  车企经营动态，定位偏市场
  // "新车",         // ClassId=107  新车上市信息，非我们关注点
  // "销量",         // ClassId=110  销量分析，非我们关注点
  // "上市公司",     // ClassId=901  财经内容，非我们关注点
];

function getActiveChannels(): { classId: number; name: string }[] {
  return ACTIVE_CHANNEL_NAMES.map((name) => ({
    name,
    classId: ALL_CHANNELS[name],
  })).filter((ch) => ch.classId !== undefined);
}

const RSS_BASE_URL = "https://auto.gasgoo.com/Rss/ClassRss.aspx";

export class GasgooCrawler extends BaseCrawler {
  readonly name = "盖世汽车";
  readonly source = "gasgoo";

  async fetchList(
    page = 1
  ): Promise<Pick<CrawledItem, "title" | "url" | "author" | "publishedAt">[]> {
    const channels = getActiveChannels();
    if (channels.length === 0) return [];
    const channel = channels[(page - 1) % channels.length];
    const url = `${RSS_BASE_URL}?ClassId=${channel.classId}`;

    try {
      const feed = await parser.parseURL(url);
      console.log(`[盖世汽车 RSS] 频道「${channel.name}」获取到 ${feed.items.length} 条`);

      return feed.items.map((item) => ({
        title: item.title || "",
        url: item.link || "",
        author: item.author || undefined,
        publishedAt: item.pubDate ? new Date(item.pubDate).toISOString() : undefined,
      }));
    } catch (err) {
      console.warn(`[盖世汽车 RSS] 频道「${channel.name}」抓取失败:`, err);
      return [];
    }
  }

  async fetchDetail(url: string): Promise<CrawledItem> {
    try {
      const resp = await fetch(url, {
        headers: {
          "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36",
        },
      });

      const html = await resp.text();
      const titleMatch = html.match(/<title>(.*?)<\/title>/);
      const textContent = html
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 6000);

      return {
        title: titleMatch?.[1]?.trim() || url,
        url,
        rawContent: textContent,
        publishedAt: new Date().toISOString(),
      };
    } catch {
      return { title: url, url, rawContent: "", publishedAt: new Date().toISOString() };
    }
  }

  /**
   * 重写 collect：RSS 自带完整正文，无需二次请求详情页。
   *
   * 去重策略（按优先级）：
   * 1. pubDate 时间窗口过滤 —— 丢弃 N 天前的旧文章，省掉后续解析和 DB 查询
   * 2. 内存 Set 去重 —— 防止同次采集跨频道重复
   * 3. DB 历史去重 —— 防止跨次采集重复
   */
  async collect(_db: BetterSQLite3Database<typeof dbSchema>, maxPages = 3): Promise<CrawledItem[]> {
    const allItems: CrawledItem[] = [];
    const seenUrls = new Set<string>(); // P0: 同次采集跨频道去重

    // P1: 只处理最近 N 天的文章
    const maxAgeDays = parseInt(process.env.CRAWLER_MAX_AGE_DAYS || "3", 10);
    const minPubTime = Date.now() - maxAgeDays * 86_400_000;

    const channels = getActiveChannels();
    const max = Math.min(maxPages, channels.length);
    for (let i = 0; i < max; i++) {
      const channel = channels[i];
      const rssUrl = `${RSS_BASE_URL}?ClassId=${channel.classId}`;

      try {
        console.log(`[盖世汽车 RSS] 频道「${channel.name}」抓取中...`);
        const feed = await parser.parseURL(rssUrl);

        let filteredCount = 0;

        for (const item of feed.items) {
          const articleUrl = item.link || "";
          if (!articleUrl) continue;

          // P1: pubDate 时间窗口过滤（放在最前面，成本最低）
          if (item.pubDate) {
            const pubTime = new Date(item.pubDate).getTime();
            if (pubTime < minPubTime) {
              filteredCount++;
              continue;
            }
          }
          // 如果 pubDate 不存在，不过滤，留给后续去重兜底

          // P0: 内存去重（同次采集跨频道）
          if (seenUrls.has(articleUrl)) {
            console.log(`[盖世 RSS] 跨频道重复，跳过: ${item.title?.slice(0, 40)}`);
            filteredCount++;
            continue;
          }
          seenUrls.add(articleUrl);

          // 历史 DB 去重（跨次采集）
          const existing = dbInstance
            .select()
            .from(schema.articles)
            .where(eq(schema.articles.url, articleUrl))
            .get();
          if (existing) {
            filteredCount++;
            continue;
          }

          // 从 RSS description (CDATA) 提取纯文本
          let rawContent = item.content || "";
          if (rawContent) {
            rawContent = rawContent
              .replace(/<\/p>/g, "\n")
              .replace(/<br\s*\/?>/gi, "\n")
              .replace(/<[^>]+>/g, "")
              .replace(/&nbsp;/g, " ")
              .replace(/&amp;/g, "&")
              .replace(/&lt;/g, "<")
              .replace(/&gt;/g, ">")
              .replace(/&quot;/g, '"')
              .replace(/\n{3,}/g, "\n\n")
              .trim()
              .slice(0, 8000);
          }

          allItems.push({
            title: item.title || "",
            url: articleUrl,
            author: item.author || undefined,
            publishedAt: item.pubDate
              ? new Date(item.pubDate).toISOString()
              : new Date().toISOString(),
            rawContent,
          });
        }

        const keptCount = feed.items.length - filteredCount;
        console.log(
          `[盖世汽车 RSS] 频道「${channel.name}」完成，` +
            `原始 ${feed.items.length} 条，过滤 ${filteredCount} 条，有效 ${keptCount} 条`
        );
      } catch (err) {
        console.warn(`[盖世汽车 RSS] 频道「${channel.name}」失败:`, err);
      }
    }

    return allItems;
  }
}
