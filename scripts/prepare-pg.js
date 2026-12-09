/**
 * Sealos / PostgreSQL 启动前置准备脚本。
 *
 * 解决 Sealos 默认 `postgres` 数据库 `public` schema 下预置系统表（如 `postgres_log`、
 * `failed_authentication_*`）导致 `prisma db push` 误判尝试删表失败的问题：
 * 1. 若用户未显式指定 `?schema=`，自动隔离至独立的 `"yuejian"` schema；
 * 2. 自动重试等待 PostgreSQL 就绪并执行 `CREATE SCHEMA IF NOT EXISTS`；
 * 3. 在 stdout 最后一行输出标准化后的 `DATABASE_URL` 供 entrypoint 导出给后续进程。
 */
const { PrismaClient } = require("@prisma/client");

async function main() {
  const rawUrl = process.env.DATABASE_URL;
  if (!rawUrl || !rawUrl.startsWith("postgres")) {
    if (rawUrl) process.stdout.write(rawUrl);
    return;
  }

  const parsed = new URL(rawUrl);
  if (!parsed.pathname || parsed.pathname === "/") {
    parsed.pathname = "/postgres";
  }

  const explicitSchema = parsed.searchParams.get("schema");
  const rawSchema =
    !explicitSchema || (parsed.pathname === "/postgres" && explicitSchema === "public")
      ? "yuejian"
      : explicitSchema;
  const safeSchema = rawSchema.replace(/[^a-zA-Z0-9_]/g, "") || "yuejian";

  const adminUrl = new URL(parsed.toString());
  adminUrl.searchParams.set("schema", "public");

  const appUrl = new URL(parsed.toString());
  appUrl.searchParams.set("schema", safeSchema);

  const prisma = new PrismaClient({
    datasources: { db: { url: adminUrl.toString() } },
  });

  const maxRetries = 10;
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      await prisma.$executeRawUnsafe(
        `CREATE SCHEMA IF NOT EXISTS "${safeSchema}"`
      );
      await prisma.$disconnect();
      process.stdout.write(appUrl.toString());
      return;
    } catch (err) {
      console.error(
        `[PreparePG] 第 ${attempt}/${maxRetries} 次连接或创建 schema 失败:`,
        err && err.message ? err.message : err
      );
      if (attempt === maxRetries) {
        await prisma.$disconnect().catch(() => undefined);
        process.exit(1);
      }
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
}

main().catch((err) => {
  console.error("[PreparePG] 初始化异常:", err);
  process.exit(1);
});
