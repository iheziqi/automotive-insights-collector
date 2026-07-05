import OpenAI from "openai";

let _client: OpenAI | null = null;

function getClient(): OpenAI {
  if (!_client) {
    const apiKey = process.env.LLM_API_KEY;
    if (!apiKey) {
      throw new Error("[LLM] 缺少 API Key！请在 .env.local 中设置 LLM_API_KEY=sk-xxx");
    }
    _client = new OpenAI({
      baseURL: process.env.LLM_BASE_URL || "https://api.deepseek.com",
      apiKey,
    });
  }
  return _client;
}

// 周报总结用高质量模型
const MODEL = process.env.LLM_MODEL || "deepseek-chat";

// 批量文章分析用快速便宜模型（如 deepseek-chat 本身就是高性价比模型）
const FAST_MODEL = process.env.LLM_FAST_MODEL || "deepseek-chat";

// ==================== 处理单条信息（快速模型） ====================

interface ArticleAnalysis {
  summary: string;
  category: string;
  tags: string[];
  keyPoints: string[];
  relevanceScore: number;
}

const ANALYSIS_SYSTEM_PROMPT = `你是一个新能源汽车行业分析师，专注于汽车电子电器架构、车载软件、人工智能与研发效能、Agent 提效等领域。

请分析以下文章，返回严格的 JSON 格式（不要包含 markdown 标记）：

{
  "summary": "50-100字的中文摘要",
  "category": "分类（从以下类别中选择一个最匹配的：电子电器架构、车载软件、AI研发效能、Agent提效、政策法规、行业趋势、竞品动态、其他）",
  "tags": ["标签1", "标签2", "标签3"],
  "keyPoints": ["核心观点1", "核心观点2", "核心观点3"],
  "relevanceScore": 0-10的整数（10为最相关：与控制器研发、电子电器架构直接相关）,
  "keep": true/false（是否值得保留，不相关的噪音信息设为false）
}`;

export async function analyzeArticle(
  title: string,
  content: string
): Promise<ArticleAnalysis & { keep: boolean }> {
  const response = await getClient().chat.completions.create({
    model: FAST_MODEL,
    messages: [
      { role: "system", content: ANALYSIS_SYSTEM_PROMPT },
      {
        role: "user",
        content: `标题：${title}\n\n内容：${content.slice(0, 6000)}`,
      },
    ],
    temperature: 0.3,
    max_tokens: 1000,
    response_format: { type: "json_object" },
  });

  const raw = response.choices[0]?.message?.content || "{}";
  try {
    const parsed = JSON.parse(raw);
    return {
      summary: parsed.summary || "",
      category: parsed.category || "其他",
      tags: parsed.tags || [],
      keyPoints: parsed.keyPoints || [],
      relevanceScore: parsed.relevanceScore || 5,
      keep: parsed.keep !== false,
    };
  } catch {
    return {
      summary: content.slice(0, 100),
      category: "其他",
      tags: [],
      keyPoints: [],
      relevanceScore: 5,
      keep: true,
    };
  }
}

// ==================== 生成周报摘要（高质量模型） ====================

const WEEKLY_SUMMARY_PROMPT = `你是一个新能源汽车行业分析师，负责为控制器研发部门生成每周行业动态周报。

请根据本周收集的行业信息，生成一份结构化的周报摘要。返回严格的 JSON 格式：

{
  "overview": "本周行业动态总览（100-200字）",
  "highlights": [
    {
      "title": "重点事件标题",
      "description": "简要描述",
      "impact": "对控制器研发的潜在影响"
    }
  ],
  "trends": ["趋势1", "趋势2"],
  "actionItems": ["建议关注1", "建议关注2"]
}`;

export async function generateWeeklyReport(
  articles: {
    title: string;
    summary: string;
    category: string;
    keyPoints: string[];
  }[]
): Promise<{
  overview: string;
  highlights: { title: string; description: string; impact: string }[];
  trends: string[];
  actionItems: string[];
}> {
  const articlesText = articles
    .map(
      (a, i) =>
        `[${i + 1}] 标题：${a.title}\n分类：${a.category}\n摘要：${a.summary}\n要点：${a.keyPoints.join("；")}`
    )
    .join("\n\n");

  const response = await getClient().chat.completions.create({
    model: MODEL,
    messages: [
      { role: "system", content: WEEKLY_SUMMARY_PROMPT },
      {
        role: "user",
        content: `本周收集到 ${articles.length} 条信息：\n\n${articlesText}`,
      },
    ],
    temperature: 0.5,
    max_tokens: 2000,
    response_format: { type: "json_object" },
  });

  const raw = response.choices[0]?.message?.content || "{}";
  try {
    return JSON.parse(raw);
  } catch {
    return {
      overview: "本周暂无行业动态摘要",
      highlights: [],
      trends: [],
      actionItems: [],
    };
  }
}
