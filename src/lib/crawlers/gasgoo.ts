/**
 * 盖世汽车 爬虫
 *
 * 目标页面: https://auto.gasgoo.com/
 * - 首页文章列表
 * - 技术频道: https://auto.gasgoo.com/tech/
 *
 * 注意：CSS 选择器需要根据实际页面结构调整。
 * 首次使用建议先手动检查页面 DOM 结构。
 */

import * as cheerio from "cheerio";
import { BaseCrawler, type CrawledItem } from "./base";

export class GasgooCrawler extends BaseCrawler {
  readonly name = "盖世汽车";
  readonly source = "gasgoo";

  private readonly BASE_URL = "https://auto.gasgoo.com";

  async fetchList(
    page = 1
  ): Promise<Pick<CrawledItem, "title" | "url" | "author" | "publishedAt">[]> {
    const url = page === 1 ? `${this.BASE_URL}/` : `${this.BASE_URL}/news/${page}.html`;

    const resp = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36",
        Accept: "text/html",
      },
    });

    if (!resp.ok) {
      throw new Error(`[盖世汽车] 请求失败: ${resp.status}`);
    }

    const html = await resp.text();
    const $ = cheerio.load(html);
    const items: Pick<CrawledItem, "title" | "url" | "author" | "publishedAt">[] = [];

    // TODO: 根据实际页面结构调整选择器
    // 常见的盖世汽车文章列表结构
    $("a[href*='/news/'], a[href*='/Article/']").each((_, el) => {
      const $el = $(el);
      const title = $el.text().trim();
      const href = $el.attr("href") || "";

      if (!title || title.length < 5 || !href) return;

      const fullUrl = href.startsWith("http") ? href : `${this.BASE_URL}${href}`;
      // 过滤掉非文章链接
      if (fullUrl.includes("/news/") || fullUrl.includes("/Article/")) {
        items.push({
          title,
          url: fullUrl,
          publishedAt: new Date().toISOString(), // 后续从页面提取
        });
      }
    });

    // 去重（按 URL）
    const seen = new Set<string>();
    return items.filter((item) => {
      if (seen.has(item.url)) return false;
      seen.add(item.url);
      return true;
    });
  }

  async fetchDetail(url: string): Promise<CrawledItem> {
    const resp = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36",
        Accept: "text/html",
      },
    });

    if (!resp.ok) {
      throw new Error(`[盖世汽车] 详情页请求失败: ${resp.status}`);
    }

    const html = await resp.text();
    const $ = cheerio.load(html);

    // TODO: 根据实际页面结构调整选择器
    const title =
      $("h1").first().text().trim() ||
      $(".article-title").text().trim() ||
      $("title").text().trim();

    // 常见的文章内容选择器
    const contentSelectors = [
      ".article-content",
      ".article-body",
      ".news-content",
      ".detail-content",
      "#article-content",
      "article",
      ".content",
    ];

    let rawContent = "";
    for (const selector of contentSelectors) {
      const text = $(selector).text().trim();
      if (text.length > 100) {
        rawContent = text;
        break;
      }
    }

    // 如果没找到特定内容区，取 body 中足够长的文本
    if (!rawContent) {
      rawContent = $("body").text().trim().slice(0, 5000);
    }

    // 提取发布时间
    let publishedAt = new Date().toISOString();
    const timeEl =
      $(".time").first() || $(".date").first() || $("[datetime]").first() || $("time").first();
    if (timeEl.length) {
      const dt = timeEl.attr("datetime") || timeEl.text().trim();
      const parsed = new Date(dt);
      if (!isNaN(parsed.getTime())) {
        publishedAt = parsed.toISOString();
      }
    }

    return {
      title,
      url,
      rawContent: rawContent.slice(0, 8000),
      publishedAt,
    };
  }
}
