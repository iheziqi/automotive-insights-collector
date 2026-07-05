import { getWeeklyArticles, getAllWeekNumbers } from "@/lib/collector/pipeline";
import { generateWeeklyReport } from "@/lib/llm/client";

export const dynamic = "force-dynamic";
export const revalidate = 3600; // ISR: 每小时刷新

// 分类颜色映射
const categoryColors: Record<string, string> = {
  电子电器架构: "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200",
  车载软件: "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200",
  AI研发效能: "bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-200",
  Agent提效: "bg-orange-100 text-orange-800 dark:bg-orange-900 dark:text-orange-200",
  政策法规: "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200",
  行业趋势: "bg-teal-100 text-teal-800 dark:bg-teal-900 dark:text-teal-200",
  竞品动态: "bg-pink-100 text-pink-800 dark:bg-pink-900 dark:text-pink-200",
};

function getWeekRange(weekNumber: string): string {
  // 简单计算周起止日期
  const [year, weekStr] = weekNumber.split("-W");
  const week = parseInt(weekStr);
  const jan1 = new Date(parseInt(year), 0, 1);
  const dayOffset = (week - 1) * 7;
  const monday = new Date(jan1.getTime() + dayOffset * 86400000);
  // 调整到周一
  const day = monday.getDay();
  const diff = monday.getDate() - day + (day === 0 ? -6 : 1);
  monday.setDate(diff);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);

  const fmt = (d: Date) =>
    `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, "0")}/${String(d.getDate()).padStart(2, "0")}`;
  return `${fmt(monday)} - ${fmt(sunday)}`;
}

function ScoreBar({ score }: { score: number | null }) {
  if (score === null) return null;
  const width = Math.min(100, Math.max(0, score * 10));
  const color = score >= 7 ? "bg-green-500" : score >= 4 ? "bg-yellow-500" : "bg-red-400";

  return (
    <div className="flex items-center gap-1">
      <div className="w-16 h-1.5 bg-zinc-200 dark:bg-zinc-700 rounded-full overflow-hidden">
        <div className={`h-full rounded-full ${color}`} style={{ width: `${width}%` }} />
      </div>
      <span className="text-xs text-zinc-400">{score}/10</span>
    </div>
  );
}

export default async function HomePage() {
  const weekNumbers = await getAllWeekNumbers();
  const currentWeek = weekNumbers[weekNumbers.length - 1] || "";
  const articles = currentWeek ? await getWeeklyArticles(currentWeek) : [];

  // 生成 AI 周报总结
  let weeklyReport: Awaited<ReturnType<typeof generateWeeklyReport>> | null = null;
  if (articles.length > 0) {
    try {
      weeklyReport = await generateWeeklyReport(
        articles.map((a) => ({
          title: a.title,
          summary: a.summary || "",
          category: a.category || "其他",
          keyPoints: (() => {
            try {
              return JSON.parse(a.keyPoints || "[]");
            } catch {
              return [];
            }
          })(),
        }))
      );
    } catch {
      // LLM 不可用时跳过
    }
  }

  return (
    <div className="max-w-5xl mx-auto px-4 py-8">
      {/* 顶部信息 */}
      <div className="mb-8">
        <div className="flex items-center gap-3 mb-2">
          <h1 className="text-2xl font-bold text-zinc-900 dark:text-zinc-100">行业洞察周报</h1>
          <span className="text-sm bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 px-2 py-0.5 rounded">
            {currentWeek}
          </span>
        </div>
        <p className="text-sm text-zinc-500">
          {getWeekRange(currentWeek)} · 本周收录 {articles.length} 条信息
        </p>
      </div>

      {/* 历史周报导航 */}
      {weekNumbers.length > 1 && (
        <div className="mb-8 flex flex-wrap gap-2">
          {weekNumbers.map((wn) => (
            <a
              key={wn}
              href={`/week/${wn}`}
              className={`text-sm px-3 py-1 rounded-full transition-colors ${
                wn === currentWeek
                  ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-900"
                  : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-700"
              }`}
            >
              {wn}
            </a>
          ))}
        </div>
      )}

      {/* AI 周报总结 */}
      {weeklyReport && (
        <div className="mb-8 bg-gradient-to-br from-blue-50 to-purple-50 dark:from-blue-950 dark:to-purple-950 border border-blue-200 dark:border-blue-800 rounded-xl p-6">
          <div className="flex items-center gap-2 mb-4">
            <span className="text-lg">🤖</span>
            <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">AI 周报总结</h2>
          </div>

          <p className="text-zinc-700 dark:text-zinc-300 mb-4 leading-relaxed">
            {weeklyReport.overview}
          </p>

          {weeklyReport.highlights.length > 0 && (
            <div className="mb-4">
              <h3 className="text-sm font-semibold text-zinc-600 dark:text-zinc-400 mb-2">
                本周重点
              </h3>
              <div className="space-y-2">
                {weeklyReport.highlights.map((h, i) => (
                  <div key={i} className="bg-white/60 dark:bg-zinc-900/60 rounded-lg p-3">
                    <div className="font-medium text-zinc-900 dark:text-zinc-100">{h.title}</div>
                    <div className="text-sm text-zinc-600 dark:text-zinc-400 mt-1">
                      {h.description}
                    </div>
                    {h.impact && (
                      <div className="text-xs text-blue-600 dark:text-blue-400 mt-1">
                        💡 {h.impact}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {(weeklyReport.trends.length > 0 || weeklyReport.actionItems.length > 0) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {weeklyReport.trends.length > 0 && (
                <div>
                  <h3 className="text-sm font-semibold text-zinc-600 dark:text-zinc-400 mb-2">
                    📈 趋势观察
                  </h3>
                  <ul className="space-y-1">
                    {weeklyReport.trends.map((t, i) => (
                      <li key={i} className="text-sm text-zinc-700 dark:text-zinc-300">
                        · {t}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {weeklyReport.actionItems.length > 0 && (
                <div>
                  <h3 className="text-sm font-semibold text-zinc-600 dark:text-zinc-400 mb-2">
                    🎯 建议关注
                  </h3>
                  <ul className="space-y-1">
                    {weeklyReport.actionItems.map((a, i) => (
                      <li key={i} className="text-sm text-zinc-700 dark:text-zinc-300">
                        · {a}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* 信息列表 */}
      {articles.length === 0 ? (
        <div className="text-center py-20">
          <div className="text-4xl mb-4">📭</div>
          <h2 className="text-lg font-semibold text-zinc-500 mb-2">本周暂无行业动态</h2>
          <p className="text-sm text-zinc-400">点击下方按钮手动触发采集，或等待定时任务自动执行</p>
        </div>
      ) : (
        <div className="space-y-4">
          {articles.map((article) => (
            <article
              key={article.id}
              className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg p-5 hover:shadow-md transition-shadow"
            >
              <div className="flex items-start justify-between gap-4 mb-3">
                <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100 flex-1">
                  <a
                    href={article.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                  >
                    {article.title}
                  </a>
                </h3>
                <ScoreBar score={article.relevanceScore} />
              </div>

              {/* 分类和标签 */}
              <div className="flex flex-wrap gap-2 mb-3">
                {article.category && (
                  <span
                    className={`text-xs px-2 py-0.5 rounded-full ${
                      categoryColors[article.category] ||
                      "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400"
                    }`}
                  >
                    {article.category}
                  </span>
                )}
                {article.tags &&
                  (() => {
                    try {
                      return (JSON.parse(article.tags) as string[]).map(
                        (tag: string, i: number) => (
                          <span
                            key={i}
                            className="text-xs px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400"
                          >
                            {tag}
                          </span>
                        )
                      );
                    } catch {
                      return null;
                    }
                  })()}
              </div>

              {/* AI 摘要 */}
              {article.summary && (
                <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed mb-3">
                  {article.summary}
                </p>
              )}

              {/* 关键要点 */}
              {article.keyPoints && (
                <div>
                  {(() => {
                    try {
                      const points = JSON.parse(article.keyPoints) as string[];
                      if (points.length === 0) return null;
                      return (
                        <ul className="space-y-1">
                          {points.map((point, i) => (
                            <li
                              key={i}
                              className="text-xs text-zinc-500 dark:text-zinc-500 flex gap-2"
                            >
                              <span className="text-blue-500">•</span>
                              {point}
                            </li>
                          ))}
                        </ul>
                      );
                    } catch {
                      return null;
                    }
                  })()}
                </div>
              )}

              {/* 底部信息 */}
              <div className="flex items-center gap-4 mt-3 pt-3 border-t border-zinc-100 dark:border-zinc-800">
                <span className="text-xs text-zinc-400">
                  来源:{" "}
                  {article.source === "gasgoo"
                    ? "盖世汽车"
                    : article.source === "patent"
                      ? "专利数据库"
                      : article.source}
                </span>
                {article.publishedAt && (
                  <span className="text-xs text-zinc-400">
                    {new Date(article.publishedAt).toLocaleDateString("zh-CN")}
                  </span>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
