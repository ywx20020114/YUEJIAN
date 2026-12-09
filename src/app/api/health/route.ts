import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

/**
 * GET /api/health
 * 运维健康检查接口：用于容器探活（Docker / Sealos / 负载均衡）及状态监控。
 */
export async function GET() {
  try {
    const [paperCount, tagCount, lastSync] = await Promise.all([
      prisma.paper.count(),
      prisma.interestTag.count(),
      prisma.syncLog.findFirst({ orderBy: { createdAt: "desc" } }),
    ]);

    return NextResponse.json({
      ok: true,
      status: "healthy",
      timestamp: new Date().toISOString(),
      metrics: {
        paperCount,
        tagCount,
        lastSyncAt: lastSync?.createdAt ?? null,
        lastSyncStatus: lastSync?.status ?? null,
      },
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        status: "unhealthy",
        error: err instanceof Error ? err.message : "Database unavailable",
      },
      { status: 503 }
    );
  }
}
