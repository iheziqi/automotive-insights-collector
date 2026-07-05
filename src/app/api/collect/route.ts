import { NextResponse } from "next/server";
import { runAllCrawlers } from "@/lib/collector/pipeline";

// POST /api/collect - 手动触发一次采集
export async function POST() {
  try {
    const results = await runAllCrawlers();
    return NextResponse.json({ success: true, results });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

// GET /api/collect/logs - 查看采集日志
export async function GET() {
  const { db, schema } = await import("@/lib/db");
  const logs = db
    .select()
    .from(schema.crawlerLogs)
    .orderBy(schema.crawlerLogs.createdAt)
    .limit(20)
    .all();

  return NextResponse.json(logs);
}
