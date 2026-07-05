import { sqliteTable, text, integer, index } from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";

// 信息条目
export const articles = sqliteTable(
  "articles",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    title: text("title").notNull(),
    url: text("url").notNull().unique(),
    source: text("source").notNull(), // gasgoo | patent | rss | manual
    author: text("author"),
    summary: text("summary"), // LLM 生成的摘要
    category: text("category"), // 电子电器架构 | 车载软件 | AI研发效能 | Agent提效 | 政策法规 | 其他
    tags: text("tags"), // JSON array: ["自动驾驶", "域控制器"]
    keyPoints: text("key_points"), // JSON array: ["要点1", "要点2"]
    relevanceScore: integer("relevance_score"), // 0-10，LLM 评分
    publishedAt: text("published_at"), // ISO date
    collectedAt: text("collected_at").default(sql`(datetime('now'))`),
    weekNumber: text("week_number"), // e.g. "2026-W27"
    rawContent: text("raw_content"), // 原始内容（长文本）
  },
  (table) => ({
    weekIdx: index("week_idx").on(table.weekNumber),
    sourceIdx: index("source_idx").on(table.source),
    categoryIdx: index("category_idx").on(table.category),
    publishedIdx: index("published_idx").on(table.publishedAt),
  })
);

// 采集日志
export const crawlerLogs = sqliteTable("crawler_logs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  source: text("source").notNull(),
  status: text("status").notNull(), // success | failed | partial
  itemsCollected: integer("items_collected").default(0),
  itemsNew: integer("items_new").default(0),
  errorMessage: text("error_message"),
  createdAt: text("created_at").default(sql`(datetime('now'))`),
});
