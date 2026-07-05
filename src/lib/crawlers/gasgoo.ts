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

// 控制器研发部关注的 RSS 频道
const TARGET_CHANNELS = [
  { classId: 409, name: "新技术" },
  { classId: 601, name: "智能网联" },
  { classId: 501, name: "新能源" },
  { classId: 108, name: "行业" },
  { classId: -1, name: "盖世原创" },
];

const RSS_BASE_URL = "https://auto.gasgoo.com/Rss/ClassRss.aspx";

export class GasgooCrawler extends BaseCrawler {
  readonly name = "盖世汽车";
  readonly source = "gasgoo";

  async fetchList(
    page = 1
  ): Promise<Pick<CrawledItem, "title" | "url" | "author" | "publishedAt">[]> {
    const channel = TARGET_CHANNELS[(page - 1) % TARGET_CHANNELS.length];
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
   */
  async collect(_db: BetterSQLite3Database<typeof dbSchema>, maxPages = 3): Promise<CrawledItem[]> {
    const allItems: CrawledItem[] = [];

    for (let page = 1; page <= maxPages; page++) {
      const channel = TARGET_CHANNELS[(page - 1) % TARGET_CHANNELS.length];
      const rssUrl = `${RSS_BASE_URL}?ClassId=${channel.classId}`;

      try {
        console.log(`[盖世汽车 RSS] 频道「${channel.name}」抓取中...`);
        const feed = await parser.parseURL(rssUrl);

        for (const item of feed.items) {
          const articleUrl = item.link || "";
          if (!articleUrl) continue;

          // URL 去重
          const existing = dbInstance
            .select()
            .from(schema.articles)
            .where(eq(schema.articles.url, articleUrl))
            .get();
          if (existing) {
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

        console.log(`[盖世汽车 RSS] 频道「${channel.name}」完成，新增 ${feed.items.length} 条`);
      } catch (err) {
        console.warn(`[盖世汽车 RSS] 频道「${channel.name}」失败:`, err);
      }
    }

    return allItems;
  }
}
