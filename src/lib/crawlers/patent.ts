/**
 * 专利数据库爬虫
 *
 * 目标源:
 * - SooPAT: http://www.soopat.com/
 * - 搜索关键词: 汽车电子电器、域控制器、车载软件、智能驾驶
 *
 * 注意：SooPAT 有反爬机制，实际使用可能需要调整策略（如使用 playwright 或通过 API）
 */

import { BaseCrawler, type CrawledItem } from "./base";

export interface PatentSearchConfig {
  keywords: string[];
  maxResults?: number;
}

const DEFAULT_KEYWORDS = [
  "汽车 电子电器 架构",
  "域控制器",
  "车载 软件",
  "智能驾驶 控制器",
  "汽车 MCU",
  "车载 操作系统",
];

export class PatentCrawler extends BaseCrawler {
  readonly name = "专利数据库";
  readonly source = "patent";
  private config: PatentSearchConfig;

  constructor(config?: Partial<PatentSearchConfig>) {
    super();
    this.config = {
      keywords: config?.keywords || DEFAULT_KEYWORDS,
      maxResults: config?.maxResults || 20,
    };
  }

  async fetchList(
    page = 1
  ): Promise<Pick<CrawledItem, "title" | "url" | "author" | "publishedAt">[]> {
    // SooPAT 的搜索 URL 格式
    // http://www.soopat.com/Home/Result?SearchWord=关键词&PatentIndex=1
    const keyword = this.config.keywords[(page - 1) % this.config.keywords.length];

    const searchUrl = `http://www.soopat.com/Home/Result?SearchWord=${encodeURIComponent(keyword)}`;

    try {
      const resp = await fetch(searchUrl, {
        headers: {
          "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36",
          Accept: "text/html,application/xhtml+xml",
        },
      });

      if (!resp.ok) {
        console.warn(`[专利数据库] 请求失败: ${resp.status}，可能需要使用 Playwright 处理动态页面`);
        return [];
      }

      const html = await resp.text();
      return this.parseSearchResults(html);
    } catch (err) {
      console.warn(`[专利数据库] 抓取失败:`, err);
      return [];
    }
  }

  private parseSearchResults(
    html: string
  ): Pick<CrawledItem, "title" | "url" | "author" | "publishedAt">[] {
    const items: Pick<CrawledItem, "title" | "url" | "author" | "publishedAt">[] = [];

    // TODO: 根据 SooPAT 实际页面结构调整选择器
    // 通常专利列表包含专利号、标题、申请人、公开日期
    // 这里提供一个骨架实现，实际使用时需要根据 DOM 结构调整

    // 使用正则匹配常见的专利信息模式
    const patentRegex = /(?:CN|US|EP|WO)(\d{7,12})[A-Z]?\s*[-—]\s*(.{10,80})/g;

    let match;
    while ((match = patentRegex.exec(html)) !== null) {
      const patentNumber = match[0].split(/[-—\s]+/)[0];
      const title = match[0]
        .split(/[-—\s]+/)
        .slice(1)
        .join(" ")
        .trim();

      if (title.length > 5) {
        items.push({
          title: `${patentNumber} - ${title}`,
          url: `http://www.soopat.com/Patent/${patentNumber}`,
          publishedAt: new Date().toISOString(),
        });
      }
    }

    return items.slice(0, this.config.maxResults);
  }

  async fetchDetail(url: string): Promise<CrawledItem> {
    // 对于专利详情，提取摘要
    try {
      const resp = await fetch(url, {
        headers: {
          "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36",
        },
      });

      const html = await resp.text();

      // 简单的文本提取
      const titleMatch = html.match(/<title>(.*?)<\/title>/);
      const title = titleMatch?.[1]?.replace(/\s+/g, " ").trim() || "";

      // 提取页面文字
      const textContent = html
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 8000);

      return {
        title: title || url.split("/").pop() || "",
        url,
        rawContent: textContent,
        publishedAt: new Date().toISOString(),
      };
    } catch {
      return {
        title: url,
        url,
        rawContent: "专利详情获取失败",
        publishedAt: new Date().toISOString(),
      };
    }
  }
}
