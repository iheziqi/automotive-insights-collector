import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import * as schema from "./schema";
import path from "path";
import fs from "fs";

const dbPath = process.env.DATABASE_PATH || "./data/insights.db";

// 确保 data 目录存在
const dir = path.dirname(dbPath);
if (!fs.existsSync(dir)) {
  fs.mkdirSync(dir, { recursive: true });
}

// 全局单例，避免多 worker 锁冲突
const globalForDb = globalThis as unknown as {
  _sqliteInstance?: ReturnType<typeof createDb>;
};

function createDb() {
  const sqlite = new Database(dbPath);
  // WAL 模式支持并发读
  sqlite.pragma("journal_mode = WAL");
  // 等待锁超时 5 秒
  sqlite.pragma("busy_timeout = 5000");
  sqlite.pragma("foreign_keys = ON");
  return drizzle(sqlite, { schema });
}

const dbInstance = globalForDb._sqliteInstance ?? createDb();

// 开发环境下避免 HMR 重复创建连接
if (process.env.NODE_ENV !== "production") {
  globalForDb._sqliteInstance = dbInstance;
}

export const db = dbInstance;
export { schema };
