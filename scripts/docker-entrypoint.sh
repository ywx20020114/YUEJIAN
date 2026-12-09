#!/bin/sh
set -e

echo "[Entrypoint] 正在等待数据库就绪并同步 Prisma 表结构..."
RETRY=0
MAX_RETRIES=10
until prisma db push --skip-generate; do
  RETRY=$((RETRY + 1))
  if [ "$RETRY" -ge "$MAX_RETRIES" ]; then
    echo "[Entrypoint] 数据库连接重试超过上限，启动终止。"
    exit 1
  fi
  echo "[Entrypoint] 数据库暂未就绪，2 秒后进行第 $RETRY 次重试..."
  sleep 2
done

echo "[Entrypoint] 正在校验并初始化默认标签与起始数据..."
node prisma/seed-dist/prisma/seed.js

echo "[Entrypoint] 启动 阅见 (YueJian) Web 服务..."
exec node server.js
