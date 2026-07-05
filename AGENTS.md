<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

---

# Insights Collector - 项目开发规范

## 项目定位

面向新能源车企**控制器研发部**的行业洞察自动收集工具。聚焦技术层面（非市场/销量）。

## 技术栈

- **框架**: Next.js 16 (App Router) + TypeScript
- **数据库**: SQLite (better-sqlite3) + Drizzle ORM
- **LLM**: DeepSeek（OpenAI 协议，可切换）
- **爬虫**: Cheerio + 原生 fetch
- **前端**: Tailwind CSS + React 19

## 架构约束

1. 所有数据访问通过 `src/lib/db/index.ts` 的 `db` 单例
2. LLM 调用通过 `src/lib/llm/client.ts`，必须兼容 OpenAI 协议
3. 新爬虫继承 `src/lib/crawlers/base.ts` 的 `BaseCrawler`
4. 采集管道入口在 `src/lib/collector/pipeline.ts` → `runAllCrawlers()`

## 数据库

- 使用 `npm run db:push` 同步 schema（非 migrate，开发阶段）
- 数据文件在 `data/insights.db`
- 不要手动修改 SQLite，通过 Drizzle ORM 操作

## 关键规则

- 爬虫 CSS 选择器需标注 TODO，首次使用需要根据实际网页结构调整
- 文章去重基于 `url` 字段的 UNIQUE 约束
- 相关性 < 3 分的信息自动丢弃
- 周编号格式: `YYYY-Www`（如 `2026-W27`）
- 所有 LLM prompt 要求返回严格的 JSON，用 `response_format: { type: "json_object" }`
- 前端页面使用 `export const dynamic = "force-dynamic"` 避免构建时静态生成

## 代码规范 & Linter

- **Prettier** 负责格式化，配置文件 `.prettierrc`
- **ESLint** 负责代码质量检查，配置 `eslint.config.mjs`（集成 `eslint-config-next` + `eslint-config-prettier`）
- **每次写完代码必须执行以下检查，确保零错误才能提交**:
  1. `npm run format` — 格式化代码
  2. `npm run lint:fix` — 修复可自动修复的 lint 错误
  3. `npm run check` — 同时检查格式和 lint（不会自动修复，适合 CI）
- Prettier 和 ESLint 不得产生冲突（通过 `eslint-config-prettier` 关闭 ESLint 中与 Prettier 冲突的规则）

## 环境变量

通过 `.env.local` 配置，必填: `LLM_API_KEY`，可选: `LLM_BASE_URL`, `LLM_MODEL`, `DATABASE_PATH`, `CRON_SCHEDULE`
