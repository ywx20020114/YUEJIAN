#!/bin/sh
set -e

echo "[Entrypoint] 正在等待 PostgreSQL 就绪并初始化独立 schema..."
PREPARED_URL=$(node scripts/prepare-pg.js)
if [ -n "$PREPARED_URL" ]; then
  export DATABASE_URL="$PREPARED_URL"
fi

echo "[Entrypoint] 正在同步 Prisma 数据表结构..."
prisma db push --skip-generate

echo "[Entrypoint] 正在校验并初始化默认标签与起始数据..."
node prisma/seed-dist/prisma/seed.js

echo "[Entrypoint] 启动 阅见 (YueJian) Web 服务..."
exec node server.js
