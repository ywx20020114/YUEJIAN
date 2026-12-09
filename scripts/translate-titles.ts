import { prisma } from "../src/lib/prisma";
import { IngestionService } from "../src/services/ingestion.service";

async function main() {
  console.log("[Translate] 开始扫描并将存量文献标题完整翻译为中文...");
  const ingestion = new IngestionService();
  const res = await ingestion.backfillChineseTitles(300);
  console.log("[Translate] 完成:", res);
}

main()
  .catch((err) => {
    console.error("[Translate] 失败:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
