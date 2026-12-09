import { JournalTierEvaluator } from "@/core/recommender/venue-tier";
import { AppError, errorResponse, okResponse } from "@/lib/api-response";
import { safeJsonParseArray } from "@/lib/json";
import { prisma } from "@/lib/prisma";
import { getSessionFromCookies } from "@/lib/security";
import { WeightedRecommendationEngine } from "@/services/recommendation.service";
import type { PaperSource, PaperSourceType } from "@/types/domain";

/**
 * GET /api/papers/[id]
 * 获取单篇文献完整详情以及同类延伸推荐卡片。
 */
export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const session = await getSessionFromCookies();

    const paper = await prisma.paper.findUnique({
      where: { id },
      include: {
        tags: {
          include: { tag: true },
          orderBy: { confidence: "desc" },
        },
      },
    });

    if (!paper) {
      throw new AppError("未找到该文献记录", 404, "PAPER_NOT_FOUND");
    }

    const interactions = session
      ? await prisma.userInteraction.findMany({
          where: { userId: session.userId, paperId: paper.id },
        })
      : [];

    const engine = new WeightedRecommendationEngine();
    const related = await engine.getRelatedPapers(paper.id, session?.userId, 4);

    return okResponse({
      paper: {
        id: paper.id,
        externalId: paper.externalId,
        doi: paper.doi,
        arxivId: paper.arxivId,
        source: paper.source as PaperSource,
        sourceType: paper.sourceType as PaperSourceType,
        title: paper.title,
        cardHeadline: paper.cardHeadline,
        oneLineSummary: paper.oneLineSummary,
        highlights: safeJsonParseArray<string>(paper.highlightsJson),
        abstract: paper.abstract,
        authors: safeJsonParseArray<string>(paper.authorsJson),
        journal: paper.journal,
        publishedAt: paper.publishedAt.toISOString(),
        url: paper.url,
        pdfUrl: paper.pdfUrl,
        citationCount: paper.citationCount,
        likeCount: paper.likeCount,
        bookmarkCount: paper.bookmarkCount,
        venueTier: JournalTierEvaluator.evaluate(paper.journal, paper.sourceType).tier,
        tags: paper.tags.map((pt) => ({
          id: pt.tag.id,
          slug: pt.tag.slug,
          shortName: pt.tag.shortName,
          name: pt.tag.name,
          colorToken: pt.tag.colorToken,
          confidence: pt.confidence,
        })),
        userState: {
          liked: interactions.some((i) => i.type === "LIKE"),
          bookmarked: interactions.some((i) => i.type === "BOOKMARK"),
          dismissed: interactions.some((i) => i.type === "DISMISS"),
        },
      },
      related,
    });
  } catch (err) {
    return errorResponse(err);
  }
}
