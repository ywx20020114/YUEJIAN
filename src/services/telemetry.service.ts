import crypto from "node:crypto";
import type { RankedCandidate } from "@/core/recommender/types";
import { prisma } from "@/lib/prisma";
import type { BehaviorEventType } from "@/types/domain";

/**
 * 科研用户行为与推荐曝光埋点服务 (Telemetry Service)。
 *
 * 核心职责：
 * 1. 在推荐下发时异步落库 `RecommendationExposure`（含 5 维精排特征与召回通道），
 *    零阻塞生成训练期所需的正负样本基础数据；
 * 2. 接收前端上报的点击、详情页停留时长 (`dwellMs`)、原文/PDF 跳转、引用复制、
 *    搜索与换一批刷新等行为，同步更新曝光样本标签并写入 `UserBehaviorLog` 明细流水；
 * 3. 提供聚合指标查询，方便评估 CTR、收藏率与可用训练样本数。
 */
export class TelemetryService {
  public static generateRequestId(): string {
    return `req_${crypto.randomUUID().replace(/-/g, "").slice(0, 20)}`;
  }

  /**
   * 异步记录本批次推荐曝光与特征快照（Fire-and-forget，不阻塞推荐响应）。
   */
  public static recordExposuresAsync(params: {
    requestId: string;
    userId?: string;
    page: number;
    pageSize: number;
    candidates: RankedCandidate[];
  }): void {
    if (params.candidates.length === 0 || process.env.NODE_ENV === "test") {
      return;
    }

    const offset = (params.page - 1) * params.pageSize;
    const rows = params.candidates.map((cand, idx) => ({
      requestId: params.requestId,
      userId: params.userId ?? null,
      paperId: cand.paper.id,
      position: offset + idx,
      recallPaths: Array.from(cand.recallPaths).join(","),
      fineScore: cand.fineScore,
      featuresJson: JSON.stringify(cand.featureBreakdown),
    }));

    void prisma.recommendationExposure
      .createMany({
        data: rows,
      })
      .catch((err) => {
        console.warn("[Telemetry] 曝光埋点写入失败:", err);
      });
  }

  /**
   * 记录单条用户行为事件，并反哺对应 `RecommendationExposure` 样本标签。
   */
  public static async trackBehavior(input: {
    userId?: string;
    sessionAnonId?: string;
    paperId?: string;
    requestId?: string;
    eventType: BehaviorEventType;
    durationMs?: number;
    metadata?: Record<string, unknown>;
  }): Promise<void> {
    const durationMs = Math.max(0, Math.min(3_600_000, Math.round(input.durationMs ?? 0)));

    await prisma.userBehaviorLog.create({
      data: {
        userId: input.userId ?? null,
        sessionAnonId: input.sessionAnonId ?? null,
        paperId: input.paperId ?? null,
        requestId: input.requestId ?? null,
        eventType: input.eventType,
        durationMs,
        metadataJson: JSON.stringify(input.metadata ?? {}),
      },
    });

    if (!input.requestId || !input.paperId) {
      return;
    }

    const updateData: Record<string, unknown> = {};
    if (input.eventType === "DETAIL_OPEN") {
      updateData.clicked = true;
    } else if (input.eventType === "DETAIL_DWELL" && durationMs > 0) {
      updateData.clicked = true;
      updateData.dwellMs = { increment: durationMs };
    } else if (
      input.eventType === "OPEN_ORIGIN" ||
      input.eventType === "OPEN_PDF" ||
      input.eventType === "COPY_CITATION"
    ) {
      updateData.clicked = true;
      updateData.openedSource = true;
    } else if (input.eventType === "LIKE") {
      updateData.liked = Boolean(input.metadata?.active ?? true);
    } else if (input.eventType === "BOOKMARK") {
      updateData.bookmarked = Boolean(input.metadata?.active ?? true);
    } else if (input.eventType === "DISMISS") {
      updateData.dismissed = Boolean(input.metadata?.active ?? true);
    }

    if (Object.keys(updateData).length > 0) {
      await prisma.recommendationExposure
        .updateMany({
          where: {
            requestId: input.requestId,
            paperId: input.paperId,
          },
          data: updateData,
        })
        .catch(() => undefined);
    }
  }

  /**
   * 汇总当前留存的用户行为与推荐训练样本统计指标。
   */
  public static async getAnalyticsSummary() {
    const [totalExposures, clickedCount, bookmarkedCount, openedSourceCount, totalEvents, avgDwell] =
      await Promise.all([
        prisma.recommendationExposure.count(),
        prisma.recommendationExposure.count({ where: { clicked: true } }),
        prisma.recommendationExposure.count({ where: { bookmarked: true } }),
        prisma.recommendationExposure.count({ where: { openedSource: true } }),
        prisma.userBehaviorLog.count(),
        prisma.recommendationExposure.aggregate({
          _avg: { dwellMs: true },
          where: { dwellMs: { gt: 0 } },
        }),
      ]);

    const ctr = totalExposures > 0 ? Number((clickedCount / totalExposures).toFixed(4)) : 0;
    const bookmarkRate =
      totalExposures > 0 ? Number((bookmarkedCount / totalExposures).toFixed(4)) : 0;

    return {
      totalExposures,
      clickedCount,
      bookmarkedCount,
      openedSourceCount,
      totalEvents,
      ctr,
      bookmarkRate,
      avgDwellMs: Math.round(avgDwell._avg.dwellMs ?? 0),
    };
  }
}
