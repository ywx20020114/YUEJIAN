import { z } from "zod";
import { AppError, errorResponse, okResponse } from "@/lib/api-response";
import { prisma } from "@/lib/prisma";
import { getSessionFromCookies } from "@/lib/security";
import { TelemetryService } from "@/services/telemetry.service";

const interactSchema = z.object({
  type: z.enum(["LIKE", "BOOKMARK", "DISMISS"]),
  requestId: z.string().min(1).optional(),
  sessionAnonId: z.string().max(64).optional(),
});

/**
 * POST /api/papers/[id]/interact
 * 切换用户对文献的点赞、收藏或不感兴趣状态，并同步更新计数字段。
 */
export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSessionFromCookies();
    if (!session) {
      throw new AppError("请先登录后再收藏或点赞文献", 401, "UNAUTHORIZED");
    }

    const { id: paperId } = await context.params;
    const body = await req.json();
    const { type, requestId, sessionAnonId } = interactSchema.parse(body);

    const paper = await prisma.paper.findUnique({ where: { id: paperId } });
    if (!paper) {
      throw new AppError("文献不存在", 404, "PAPER_NOT_FOUND");
    }

    const result = await prisma.$transaction(async (tx) => {
      const existing = await tx.userInteraction.findUnique({
        where: {
          userId_paperId_type: {
            userId: session.userId,
            paperId,
            type,
          },
        },
      });

      let active = false;
      if (existing) {
        await tx.userInteraction.delete({ where: { id: existing.id } });
        active = false;
      } else {
        await tx.userInteraction.create({
          data: {
            userId: session.userId,
            paperId,
            type,
          },
        });
        active = true;
      }

      // 重新统计冗余计数，保证并发操作下计数绝对准确
      const [likeCount, bookmarkCount] = await Promise.all([
        tx.userInteraction.count({ where: { paperId, type: "LIKE" } }),
        tx.userInteraction.count({ where: { paperId, type: "BOOKMARK" } }),
      ]);

      await tx.paper.update({
        where: { id: paperId },
        data: { likeCount, bookmarkCount },
      });

      return { active, likeCount, bookmarkCount };
    });

    // 异步更新曝光样本与用户行为流水
    void TelemetryService.trackBehavior({
      userId: session.userId,
      sessionAnonId,
      paperId,
      requestId,
      eventType: type,
      metadata: { active: result.active },
    }).catch(() => undefined);

    return okResponse({
      paperId,
      type,
      active: result.active,
      likeCount: result.likeCount,
      bookmarkCount: result.bookmarkCount,
    });
  } catch (err) {
    return errorResponse(err);
  }
}
