# ⚡ Insights Collector

> 面向**新能源汽车控制器研发部**的 AI Native 行业洞察自动收集工具

[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-blue)](https://www.typescriptlang.org/)
[![Next.js](https://img.shields.io/badge/Next.js-16.x-black)](https://nextjs.org/)
[![Drizzle](https://img.shields.io/badge/Drizzle-ORM-orange)](https://orm.drizzle.team/)
[![SQLite](https://img.shields.io/badge/SQLite-3-green)](https://www.sqlite.org/)
[![License](https://img.shields.io/badge/license-MIT-green)](./LICENSE)

---

## 一、项目背景

### 问题

「五看三定」是新能源汽车行业常用的战略洞察方法。传统方式下，团队成员需要各自手动搜寻、整理行业信息，再汇总成报告 —— **费时费力，且容易遗漏关键信息**。

### 定位

本项目面向**控制器研发部**，聚焦于以下核心方向：

| 关注领域          | 说明                                   |
| ----------------- | -------------------------------------- |
| **电子电器架构**  | 域控制器、中央计算平台、Zonal 架构演进 |
| **车载软件**      | AUTOSAR、SOA、车载 OS、OTA             |
| **AI × 研发效能** | AI 辅助编码、测试自动化、CI/CD 智能化  |
| **Agent 提效**    | AI Agent 在研发流程中的落地应用        |
| **竞品动态**      | 竞品车型的技术路线、控制器方案         |
| **政策法规**      | 国内外汽车电子相关法规、标准更新       |

> ⚠️ 与公司市场部/战略部不同，我们不关注销量、市场份额等宏观指标，而是关注**技术层面的行业动态**。

### 核心思路

```
传统方式: 人工搜索 → 手动整理 → 汇总报告（每周耗时 3-5 小时）
本  工  具: 自动采集 → AI 分析 → 自动生成周报（每周 5 分钟）
```

---

## 二、核心架构

### 整体架构

```mermaid
flowchart TB
    subgraph 信息采集层
        A1[盖世汽车爬虫]
        A2[专利数据库爬虫]
        A3[更多信息源...]
    end

    subgraph AI处理层
        B1["LLM 摘要生成
        （DeepSeek / OpenAI 兼容）"]
        B2["LLM 分类 + 标签"]
        B3["LLM 相关性评分
        （0-10分）"]
        B4["噪音过滤
        （相关性 < 3 自动丢弃）"]
        B5["LLM 周报洞察
        趋势 + 建议"]
    end

    subgraph 存储层
        C[(SQLite
        WAL 模式
        高并发读)]
    end

    subgraph 输出层
        D1[📊 网页周报
        本周首页]
        D2[📅 历史归档
        按周浏览]
    end

    subgraph 调度层
        E1["⏰ 定时任务
        node-cron / GitHub Actions"]
    end

    A1 --> B1
    A2 --> B1
    A3 --> B1
    B1 --> B2
    B2 --> B3
    B3 --> B4
    B4 --> C
    C --> D1
    C --> D2
    C --> B5
    B5 --> D1
    E1 --> A1
    E1 --> A2
```

### 数据流（单条信息处理链路）

```mermaid
flowchart LR
    A[爬虫抓取] --> B[URL 去重]
    B --> C{数据库中\n已存在?}
    C -->|是| D[跳过]
    C -->|否| E[提取正文]
    E --> F[LLM 分析]
    F --> G{相关性\n≥ 3?}
    G -->|否| H[丢弃噪音]
    G -->|是| I[写入 SQLite]
    I --> J[按周生成报告]
```

### 项目结构

```
insights-collector/
├── src/
│   ├── app/                        # Next.js App Router
│   │   ├── page.tsx                # 本周周报首页（含 AI 总结）
│   │   ├── week/[id]/page.tsx      # 历史周报页
│   │   ├── api/collect/route.ts    # POST 手动触发采集
│   │   ├── layout.tsx              # 全局布局
│   │   └── globals.css             # Tailwind CSS
│   ├── lib/
│   │   ├── db/
│   │   │   ├── schema.ts           # 数据表定义
│   │   │   └── index.ts            # SQLite 连接（单例 + WAL）
│   │   ├── llm/
│   │   │   └── client.ts           # LLM 客户端（OpenAI 协议）
│   │   ├── crawlers/
│   │   │   ├── base.ts             # 爬虫抽象基类
│   │   │   ├── gasgoo.ts           # 盖世汽车爬虫
│   │   │   ├── patent.ts           # 专利数据库爬虫
│   │   │   └── index.ts            # 导出
│   │   └── collector/
│   │       └── pipeline.ts         # 核心管道：采集→分析→入库
│   └── scripts/
│       └── cron.ts                 # 定时采集任务
├── data/                           # SQLite 数据文件
├── drizzle/                        # Drizzle 迁移文件
├── drizzle.config.ts               # Drizzle 配置
├── package.json
├── tsconfig.json
└── .env.local                      # 环境变量（API Key 等）
```

---

## 三、技术栈

| 层级   | 技术                        | 选型理由                                   |
| ------ | --------------------------- | ------------------------------------------ |
| 框架   | **Next.js 16** (App Router) | 全栈一体，SSR + API Routes 一个项目搞定    |
| 语言   | **TypeScript**              | 类型安全，团队熟悉                         |
| 数据库 | **SQLite** (better-sqlite3) | 零依赖部署，单文件足够，WAL 模式支持高并发 |
| ORM    | **Drizzle**                 | 轻量、TypeScript-first、无代码生成         |
| LLM    | **DeepSeek** (OpenAI 协议)  | 性价比高，中文能力强；协议兼容，可无缝切换 |
| 爬虫   | **Cheerio** + 原生 fetch    | 静态页面解析，轻量高效                     |
| 前端   | **Tailwind CSS** + React 19 | 快速出界面，暗色模式支持                   |
| 调度   | **node-cron**               | 内建定时任务，可替代为 GitHub Actions      |

---

## 四、数据库设计

### `articles` 表

| 字段              | 类型          | 说明                                                                                    |
| ----------------- | ------------- | --------------------------------------------------------------------------------------- |
| `id`              | INTEGER (PK)  | 自增主键                                                                                |
| `title`           | TEXT          | 文章标题                                                                                |
| `url`             | TEXT (UNIQUE) | 原始链接（用于去重）                                                                    |
| `source`          | TEXT          | 来源：`gasgoo` / `patent` / `rss` / `manual`                                            |
| `author`          | TEXT          | 作者（可选）                                                                            |
| `summary`         | TEXT          | LLM 生成摘要（50-100 字）                                                               |
| `category`        | TEXT          | 分类：电子电器架构 / 车载软件 / AI研发效能 / Agent提效 / 政策法规 / 行业趋势 / 竞品动态 |
| `tags`            | TEXT (JSON)   | 标签数组：`["自动驾驶", "域控制器"]`                                                    |
| `key_points`      | TEXT (JSON)   | 核心观点数组                                                                            |
| `relevance_score` | INTEGER       | LLM 相关性评分 0-10                                                                     |
| `published_at`    | TEXT (ISO)    | 原文发布时间                                                                            |
| `collected_at`    | TEXT (ISO)    | 采集时间                                                                                |
| `week_number`     | TEXT          | 周编号：`2026-W27`                                                                      |
| `raw_content`     | TEXT          | 原始内容（用于 LLM 分析）                                                               |

### `crawler_logs` 表

| 字段              | 类型         | 说明                                   |
| ----------------- | ------------ | -------------------------------------- |
| `id`              | INTEGER (PK) | 自增主键                               |
| `source`          | TEXT         | 爬虫来源                               |
| `status`          | TEXT         | 状态：`success` / `failed` / `partial` |
| `items_collected` | INTEGER      | 采集总数                               |
| `items_new`       | INTEGER      | 新增数                                 |
| `error_message`   | TEXT         | 错误信息                               |
| `created_at`      | TEXT (ISO)   | 记录时间                               |

---

## 五、快速开始

### 1. 环境要求

- **Node.js** ≥ 18（推荐 22+）
- **npm** ≥ 9

### 2. 安装依赖

```bash
npm install
```

### 3. 配置环境变量

编辑 `.env.local`：

```bash
# LLM 配置（必填）
LLM_BASE_URL=https://api.deepseek.com
LLM_API_KEY=sk-your-api-key-here   # 👈 替换为你的 Key
LLM_MODEL=deepseek-chat

# 数据库路径（可选）
DATABASE_PATH=./data/insights.db

# 定时采集计划（可选）
CRON_SCHEDULE=0 8 * * *
```

### 4. 初始化数据库

```bash
npm run db:push
```

### 5. 启动开发服务器

```bash
npm run dev
```

打开 **http://localhost:3000** 即可看到周报页面。

### 6. 手动触发采集

```bash
# 方法 1: 通过 API（在另一个终端）
curl -X POST http://localhost:3000/api/collect

# 方法 2: 运行定时脚本
npm run collect
```

---

## 六、使用指南

### 采集流程

1. **爬虫抓取**：从盖世汽车、专利数据库等源爬取最新文章
2. **URL 去重**：跳过数据库中已存在的文章
3. **LLM 分析**：调用 DeepSeek 对每篇文章进行：
   - 生成 50-100 字中文摘要
   - 自动分类（电子电器架构 / 车载软件 / AI研发效能 等）
   - 提取标签（如"域控制器"、"AUTOSAR"）
   - 抽取 3 个核心观点
   - 评估相关性评分（0-10 分）
4. **噪音过滤**：相关性 < 3 分的自动丢弃
5. **入库**：写入 SQLite，标记当前周编号
6. **周报呈现**：网页按周展示，AI 自动生成总览 + 重点 + 趋势 + 建议

### 网页功能

- **本周首页**：最新周报，含 AI 总结 + 信息卡片（摘要、标签、评分条）
- **历史归档**：顶部标签切换查看历史各周
- **评分条**：每篇文章右侧绿色/黄色/红色条形图，直观判断相关性
- **暗色模式**：跟随系统

### 定时采集

#### 方式 A：node-cron（本地持续运行）

```bash
npm run collect
```

默认每天早上 8:00 执行，可在 `.env.local` 中修改 `CRON_SCHEDULE`。

#### 方式 B：GitHub Actions（推荐生产环境）

```yaml
name: Daily Collection
on:
  schedule:
    - cron: "0 8 * * *" # 每天 8:00 UTC
jobs:
  collect:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
      - run: npm ci
      - run: npm run collect
        env:
          LLM_API_KEY: ${{ secrets.LLM_API_KEY }}
```

---

## 七、扩展指南

### 添加新的爬虫

1. 在 `src/lib/crawlers/` 下新建文件，继承 `BaseCrawler`：

```typescript
import { BaseCrawler } from "./base";

export class MyCrawler extends BaseCrawler {
  readonly name = "我的数据源";
  readonly source = "my_source";

  async fetchList(page = 1) {
    // 返回文章列表（标题、URL 等）
  }

  async fetchDetail(url: string) {
    // 返回文章详情（标题、正文等）
  }
}
```

2. 在 `src/lib/collector/pipeline.ts` 中注册：

```typescript
const crawlers: BaseCrawler[] = [
  new GasgooCrawler(),
  new PatentCrawler(),
  new MyCrawler(), // 👈 新增
];
```

### 切换 LLM 提供商

只需修改 `.env.local`：

```bash
# 通义千问
LLM_BASE_URL=https://dashscope.aliyuncs.com/compatible-mode/v1
LLM_MODEL=qwen-turbo

# OpenAI
LLM_BASE_URL=https://api.openai.com/v1
LLM_MODEL=gpt-4o-mini
```

---

## 八、路线图

- [x] **Phase 1 - MVP**：项目脚手架、SQLite 存储、LLM 分析、网页周报
- [x] **Phase 2 - 爬虫**：盖世汽车 + 专利数据库爬虫骨架
- [ ] **Phase 3 - 调优**：爬虫选择器实测调优、信息源扩展（RSS、公众号等）
- [ ] **Phase 4 - 智能分析**：跨信息聚合洞察、趋势追踪、个性化关注
- [ ] **Phase 5 - 多渠道输出**：飞书/钉钉推送、Markdown/PDF 导出
- [ ] **Phase 6 - 部署**：Docker 化、GitHub Actions 定时执行

---

## 九、常见问题

### Q: 爬虫抓不到数据？

爬虫的 CSS 选择器需要根据实际网页结构调整。打开目标网站 → F12 开发者工具 → 检查 DOM 结构 → 修改对应爬虫文件中的 `$("selector")` 选择器。

### Q: 想切换到其他 LLM？

修改 `.env.local` 中的 `LLM_BASE_URL` 和 `LLM_MODEL`。只要支持 OpenAI 协议即可（通义千问、GLM、Moonshot 等都支持）。

### Q: 数据库从哪里迁移到 PostgreSQL？

Drizzle 支持多数据库。修改 `drizzle.config.ts` 的 `dialect`，替换 `src/lib/db/index.ts` 中的连接逻辑即可。迁移脚本通过 `drizzle-kit generate` 自动生成。

### Q: 如何手动添加一条信息？

暂未提供 UI 录入界面，可以直接通过 API 写入或手动插入 SQLite：

```sql
INSERT INTO articles (title, url, source, summary, category, week_number)
VALUES ('文章标题', 'https://...', 'manual', '摘要', 'AI研发效能', '2026-W27');
```

---

## 十、License

MIT
