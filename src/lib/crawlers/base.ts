/**
 * 爬虫基类 - 定义统一的爬虫接口和通用逻辑
 */

import { eq } from "drizzle-orm";
import type { BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import * as schema from "@/lib/db/schema";

export interface CrawledItem {
  title: string;
  url: string;
  author?: string;
  publishedAt?: string;
  rawContent: string;
}

export abstract class BaseCrawler {
  abstract readonly name: string;
  abstract readonly source: string;

  /** 爬取文章列表（分页） */
  abstract fetchList(
    page?: number
  ): Promise<Pick<CrawledItem, "title" | "url" | "author" | "publishedAt">[]>;

  /** 爬取文章详情 */
  abstract fetchDetail(url: string): Promise<CrawledItem>;

  /** 完整采集流程：列表 → 详情 → 去重 → 返回 */
  async collect(db: BetterSQLite3Database<typeof schema>, maxPages = 3): Promise<CrawledItem[]> {
    const allItems: CrawledItem[] = [];

    for (let page = 1; page <= maxPages; page++) {
      const list = await this.fetchList(page);

      for (const item of list) {
        // 去重
        const existing = db
          .select()
          .from(schema.articles)
          .where(eq(schema.articles.url, item.url))
          .get();

        if (existing) continue;

        try {
          const detail = await this.fetchDetail(item.url);
          allItems.push(detail);
        } catch (err) {
          console.warn(`[${this.name}] 抓取详情失败: ${item.url}`, err);
        }
      }
    }

    return allItems;
  }
}
