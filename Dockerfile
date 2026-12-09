# ==============================================================================
# 阅见 (YueJian) 生产级多阶段 Docker 镜像构建文件
# 支持 Sealos / Zeabur / 阿里云 / 腾讯云轻量服务器一键容器部署
# 启动时自动完成 PostgreSQL 建表 (prisma db push) 与初始数据幂等初始化
# ==============================================================================

FROM node:20-alpine AS base
WORKDIR /app

FROM base AS deps
ARG NPM_REGISTRY=https://registry.npmjs.org
COPY package.json package-lock.json* ./
RUN npm config set registry "$NPM_REGISTRY" && npm ci

FROM base AS builder
ARG DB_PROVIDER=postgresql
ENV DATABASE_URL="postgresql://builder:builder@localhost:5432/yuejian"
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# 容器部署默认使用 PostgreSQL（本地开发保留 SQLite，互不干扰）
RUN if [ "$DB_PROVIDER" = "postgresql" ]; then \
      sed -i 's/provider = "sqlite"/provider = "postgresql"/' prisma/schema.prisma; \
    fi
RUN npx prisma generate
RUN node node_modules/esbuild/bin/esbuild prisma/seed.ts --bundle --platform=node --external:@prisma/client --outfile=prisma/seed.cjs
RUN npm run build

FROM base AS runner
ARG NPM_REGISTRY=https://registry.npmjs.org
ENV NODE_ENV=production
ENV PORT=3000

RUN addgroup --system --gid 1001 nodejs && adduser --system --uid 1001 nextjs

# 安装轻量 prisma CLI 以便容器启动时无感执行 prisma db push
RUN npm config set registry "$NPM_REGISTRY" && npm install -g prisma@6.2.1 && npm cache clean --force

COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nodejs /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=builder --chown=nextjs:nodejs /app/node_modules/@prisma/client ./node_modules/@prisma/client
COPY --from=builder --chown=nextjs:nodejs /app/prisma ./prisma
COPY --from=builder --chown=nextjs:nodejs /app/scripts/docker-entrypoint.sh ./scripts/docker-entrypoint.sh

RUN sed -i 's/\r$//' ./scripts/docker-entrypoint.sh && chmod +x ./scripts/docker-entrypoint.sh

USER nextjs
EXPOSE 3000

CMD ["./scripts/docker-entrypoint.sh"]
