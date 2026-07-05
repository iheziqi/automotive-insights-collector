/**
 * 定时采集任务脚本
 *
 * 用法: npx tsx src/scripts/cron.ts
 * 或用 node-cron 集成到 Next.js 启动时自动运行
 *
 * 也可配合 GitHub Actions / cron job 定时执行
 */

// import cron from "node-cron";
import dotenv from "dotenv";

// tsx 不会自动加载 .env.local，需要手动指定
dotenv.config({ path: ".env.local" });
import { runAllCrawlers } from "@/lib/collector/pipeline";

const schedule = process.env.CRON_SCHEDULE || "0 8 * * *"; // 默认每天早上8点

console.log(`[Cron] 定时采集已启动，计划: ${schedule}`);

// 启动时立即执行一次
console.log("[Cron] 启动时执行首次采集...");
runAllCrawlers()
  .then((results) => {
    console.log("[Cron] 首次采集完成:", results);
  })
  .catch(console.error);

// // 定时执行
// cron.schedule(schedule, async () => {
//   console.log(`[Cron] 定时采集触发: ${new Date().toISOString()}`);
//   try {
//     const results = await runAllCrawlers();
//     console.log("[Cron] 采集完成:", results);
//   } catch (err) {
//     console.error("[Cron] 采集失败:", err);
//   }
// });

// // 保持进程运行
// process.stdin.resume();
