import Link from "next/link";
import { getWeeklyArticles } from "@/lib/collector/pipeline";

export const dynamic = "force-dynamic";

const categoryColors: Record<string, string> = {
  电子电器架构: "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200",
  车载软件: "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200",
  AI研发效能: "bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-200",
  Agent提效: "bg-orange-100 text-orange-800 dark:bg-orange-900 dark:text-orange-200",
  政策法规: "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200",
  行业趋势: "bg-teal-100 text-teal-800 dark:bg-teal-900 dark:text-teal-200",
  竞品动态: "bg-pink-100 text-pink-800 dark:bg-pink-900 dark:text-pink-200",
};

export default async function WeekPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const articles = await getWeeklyArticles(decodeURIComponent(id));

  return (
    <div className="max-w-5xl mx-auto px-4 py-8">
      <div className="mb-8">
        <Link
          href="/"
          className="text-sm text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300 transition-colors mb-4 inline-block"
        >
          ← 返回最新周报
        </Link>
        <h1 className="text-2xl font-bold text-zinc-900 dark:text-zinc-100">
          历史周报 · {decodeURIComponent(id)}
        </h1>
        <p className="text-sm text-zinc-500 mt-1">共 {articles.length} 条信息</p>
      </div>

      {articles.length === 0 ? (
        <div className="text-center py-20">
          <div className="text-4xl mb-4">📭</div>
          <p className="text-zinc-500">该周暂无数据</p>
        </div>
      ) : (
        <div className="space-y-4">
          {articles.map((article) => (
            <article
              key={article.id}
              className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg p-5"
            >
              <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100 mb-3">
                <a
                  href={article.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                >
                  {article.title}
                </a>
              </h3>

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
              </div>

              {article.summary && (
                <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  {article.summary}
                </p>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
