import { IngestionService } from "../src/services/ingestion.service";
import { prisma } from "../src/lib/prisma";

/**
 * 独立命令行文献同步脚本。
 *
 * 用法：
 * - 本地手动同步：npm run sync:papers
 * - 生产定时任务：由 GitHub Actions 或服务器 Crontab 每日凌晨执行，
 *   从 Crossref / arXiv / OpenAlex 拉取最新有机半导体文献写入数据库。
 */
async function main() {
  const perTagLimit = Number(process.env.SYNC_PER_TAG_LIMIT || "3");
  console.log(`[Sync] 开始从开放学术数据源同步有机半导体最新文献 (perTagLimit=${perTagLimit})...`);

  const ingestion = new IngestionService();
  const summary = await ingestion.syncLatestOrganicSemiconductorPapers({
    perTagLimit,
  });

  console.log("[Sync] 同步结果汇总:", JSON.stringify(summary, null, 2));
}

main()
  .catch((err) => {
    console.error("[Sync] 同步异常:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
