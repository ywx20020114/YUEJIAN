import type { IRecommendationEngine } from "@/core/interfaces";
import { CoarseRankerStage } from "@/core/recommender/coarse-ranker";
import { FineRankerStage } from "@/core/recommender/fine-ranker";
import { DiversityMixerStage } from "@/core/recommender/mixer";
import { MultiPathRecallStage } from "@/core/recommender/recall";
import { SparseSemanticVectorizer } from "@/core/recommender/text-vectorizer";
import type { InternalPaperEntity, RankingContext } from "@/core/recommender/types";
import { JournalTierEvaluator } from "@/core/recommender/venue-tier";
import { safeJsonParseArray } from "@/lib/json";
import { prisma } from "@/lib/prisma";
import { TelemetryService } from "@/services/telemetry.service";
import type {
  PaperCardDTO,
  PaperFeedQuery,
  PaperFeedResult,
  PaperSource,
  PaperSourceType,
  TimeRangeFilter,
} from "@/types/domain";

/**
 * 现代多阶段学术文献推荐引擎（召回 -> 粗排 -> 精排 -> 混排）。
 *
 * 完整流水线：
 * 1. 召回层 (MultiPathRecallStage)：兴趣标签、收藏相似向量、顶刊热点、同大类跨细分探索 4 路召回；
 * 2. 粗排层 (CoarseRankerStage)：O(N) 线性快速打分截断至 Top-120 高质量候选；
 * 3. 精排层 (FineRankerStage)：融合时间双尺度衰减 (28%)、标签匹配 (26%)、
 *    期刊水平与热度 (20%)、用户收藏 TF-IDF 余弦相似度 (18%) 与跨方向探索增益 (8%)；
 * 4. 混排层 (DiversityMixerStage)：MMR 去冗余 + 同方向连续防扎堆 + 跨细分探索插槽注入。
 */
export class WeightedRecommendationEngine implements IRecommendationEngine {
  private readonly recallStage = new MultiPathRecallStage();
  private readonly coarseRanker = new CoarseRankerStage();
  private readonly fineRanker = new FineRankerStage();
  private readonly mixer = new DiversityMixerStage();

  public async getFeed(query: PaperFeedQuery): Promise<PaperFeedResult> {
    const page = Math.max(1, query.page ?? 1);
    const pageSize = Math.min(50, Math.max(1, query.pageSize ?? 10));
    const sortMode = query.sort ?? "recommended";

    const publishedAfter = this.resolveTimeRangeDate(query.timeRange ?? "all");

    // 1. 拉取用户兴趣标签、所属一级学科及历史交互（含收藏文献原文用于构建质心向量）
    const [userInterests, userInteractions] = query.userId
      ? await Promise.all([
          prisma.userInterest.findMany({
            where: { userId: query.userId },
            include: { tag: true },
          }),
          prisma.userInteraction.findMany({
            where: { userId: query.userId },
            include: {
              paper: {
                include: { tags: { include: { tag: true } } },
              },
            },
          }),
        ])
      : [[], []];

    const interestWeightByTagId = new Map<
      string,
      { weight: number; shortName: string; category: string }
    >();
    const userCategories = new Set<string>();
    for (const ui of userInterests) {
      interestWeightByTagId.set(ui.tagId, {
        weight: ui.weight,
        shortName: ui.tag.shortName,
        category: ui.tag.category,
      });
      userCategories.add(ui.tag.category);
    }

    const likedPaperIds = new Set<string>();
    const bookmarkedPaperIds = new Set<string>();
    const dismissedPaperIds = new Set<string>();
    const implicitTagAffinity = new Map<string, number>();
    const interactionPapersMap = new Map<
      string,
      { paper: InternalPaperEntity; weight: number }
    >();

    for (const inter of userInteractions) {
      if (inter.type === "LIKE") likedPaperIds.add(inter.paperId);
      if (inter.type === "BOOKMARK") bookmarkedPaperIds.add(inter.paperId);
      if (inter.type === "DISMISS") dismissedPaperIds.add(inter.paperId);

      if (inter.type === "LIKE" || inter.type === "BOOKMARK") {
        const boost = inter.type === "BOOKMARK" ? 1.5 : 0.7;
        const existing = interactionPapersMap.get(inter.paperId);
        if (!existing || boost > existing.weight) {
          interactionPapersMap.set(inter.paperId, {
            paper: inter.paper as InternalPaperEntity,
            weight: boost,
          });
        }

        for (const pt of inter.paper.tags) {
          implicitTagAffinity.set(
            pt.tagId,
            (implicitTagAffinity.get(pt.tagId) ?? 0) + boost * pt.confidence
          );
        }
      }
    }

    // 2. 构建基础结构化硬过滤条件
    const whereConditions: Record<string, unknown>[] = [];

    if (publishedAfter) {
      whereConditions.push({ publishedAt: { gte: publishedAfter } });
    }

    if (query.sourceType && query.sourceType !== "ALL") {
      whereConditions.push({ sourceType: query.sourceType });
    }

    if (query.tagSlugs && query.tagSlugs.length > 0) {
      whereConditions.push({
        tags: {
          some: {
            tag: {
              slug: { in: query.tagSlugs },
            },
          },
        },
      });
    }

    if (query.onlyBookmarked && query.userId) {
      whereConditions.push({
        id: { in: Array.from(bookmarkedPaperIds) },
      });
    } else if (dismissedPaperIds.size > 0) {
      whereConditions.push({
        id: { notIn: Array.from(dismissedPaperIds) },
      });
    }

    const searchTrimmed = query.search?.trim().toLowerCase();
    if (searchTrimmed) {
      whereConditions.push({
        OR: [
          { title: { contains: searchTrimmed } },
          { cardHeadline: { contains: searchTrimmed } },
          { oneLineSummary: { contains: searchTrimmed } },
          { abstract: { contains: searchTrimmed } },
          { journal: { contains: searchTrimmed } },
          { authorsJson: { contains: searchTrimmed } },
        ],
      });
    }

    const eligiblePapers = (await prisma.paper.findMany({
      where: whereConditions.length > 0 ? { AND: whereConditions } : undefined,
      include: {
        tags: {
          include: { tag: true },
          orderBy: { confidence: "desc" },
        },
      },
      orderBy: [{ publishedAt: "desc" }],
      take: 400,
    })) as InternalPaperEntity[];

    // 3. 统一构建语料 TF-IDF 语义向量与用户收藏质心向量
    const corpusDocsMap = new Map<
      string,
      { id: string; title: string; abstract: string; tagSlugs: string[] }
    >();
    for (const p of eligiblePapers) {
      corpusDocsMap.set(p.id, {
        id: p.id,
        title: p.title,
        abstract: p.abstract,
        tagSlugs: p.tags.map((t) => t.tag.slug),
      });
    }
    for (const { paper } of interactionPapersMap.values()) {
      if (!corpusDocsMap.has(paper.id)) {
        corpusDocsMap.set(paper.id, {
          id: paper.id,
          title: paper.title,
          abstract: paper.abstract,
          tagSlugs: paper.tags.map((t) => t.tag.slug),
        });
      }
    }

    const vectorsByPaperId = SparseSemanticVectorizer.buildCorpusVectors(
      Array.from(corpusDocsMap.values())
    );

    const bookmarkVectorInputs = Array.from(interactionPapersMap.values())
      .map(({ paper, weight }) => ({
        vector: vectorsByPaperId.get(paper.id) ?? new Map<string, number>(),
        weight,
      }))
      .filter((x) => x.vector.size > 0);

    const bookmarkCentroidVector =
      SparseSemanticVectorizer.buildWeightedCentroid(bookmarkVectorInputs);

    const ctx: RankingContext = {
      nowMs: Date.now(),
      interestWeightByTagId,
      userCategories,
      implicitTagAffinity,
      bookmarkCentroidVector,
      likedPaperIds,
      bookmarkedPaperIds,
      dismissedPaperIds,
      seenPaperIds: new Set(query.seenIds ?? []),
      refreshSeed: query.refreshSeed?.trim() || "",
      isExplicitTagFiltered: Boolean(query.tagSlugs && query.tagSlugs.length > 0),
    };

    // 4. 运行核心推荐流水线或确定性排序（最新 / 最热 / 收藏夹）
    let orderedDTOs: PaperCardDTO[];
    let requestId: string | undefined;
    const startIdx = (page - 1) * pageSize;

    if (sortMode === "recommended" && !query.onlyBookmarked) {
      const recalled = this.recallStage.recall(eligiblePapers, vectorsByPaperId, ctx);
      const coarsePruned = this.coarseRanker.rankAndPrune(recalled, ctx, 120);
      const fineRanked = this.fineRanker.rank(coarsePruned, ctx);
      const mixed = this.mixer.mix(fineRanked, ctx, 0.78);
      orderedDTOs = mixed.map((m) => m.dto);

      requestId = TelemetryService.generateRequestId();
      TelemetryService.recordExposuresAsync({
        requestId,
        userId: query.userId,
        page,
        pageSize,
        candidates: mixed.slice(startIdx, startIdx + pageSize),
      });
    } else {
      const allAsRecalled = eligiblePapers.map((paper) => ({
        paper,
        recallPaths: new Set<"interest">(["interest"]),
        coarseScore: 0,
        vector: vectorsByPaperId.get(paper.id) ?? new Map(),
        venueInfo: JournalTierEvaluator.evaluate(paper.journal, paper.sourceType),
      }));
      const enriched = this.fineRanker.rank(allAsRecalled, ctx);

      if (sortMode === "latest") {
        enriched.sort(
          (a, b) => b.paper.publishedAt.getTime() - a.paper.publishedAt.getTime()
        );
      } else if (sortMode === "popular") {
        enriched.sort((a, b) => {
          const popA =
            a.venueInfo.score * 40 +
            a.paper.citationCount +
            a.paper.bookmarkCount * 3 +
            a.paper.likeCount * 2;
          const popB =
            b.venueInfo.score * 40 +
            b.paper.citationCount +
            b.paper.bookmarkCount * 3 +
            b.paper.likeCount * 2;
          return popB - popA;
        });
      }
      orderedDTOs = enriched.map((e) => e.dto);
    }

    const total = orderedDTOs.length;
    const items = orderedDTOs.slice(startIdx, startIdx + pageSize);

    return {
      items,
      total,
      page,
      pageSize,
      hasMore: startIdx + items.length < total,
      requestId,
    };
  }

  public async getRelatedPapers(
    paperId: string,
    userId?: string,
    limit = 4
  ): Promise<PaperCardDTO[]> {
    const target = await prisma.paper.findUnique({
      where: { id: paperId },
      include: { tags: true },
    });

    if (!target) return [];
    const targetTagIds = target.tags.map((t) => t.tagId);
    if (targetTagIds.length === 0) return [];

    const related = await prisma.paper.findMany({
      where: {
        id: { not: paperId },
        tags: {
          some: {
            tagId: { in: targetTagIds },
          },
        },
      },
      include: {
        tags: {
          include: { tag: true },
          orderBy: { confidence: "desc" },
        },
      },
      orderBy: [{ publishedAt: "desc" }],
      take: limit,
    });

    const userInteractions = userId
      ? await prisma.userInteraction.findMany({
          where: {
            userId,
            paperId: { in: related.map((r) => r.id) },
          },
        })
      : [];

    return related.map((paper) => {
      const states = userInteractions.filter((u) => u.paperId === paper.id);
      return this.mapPaperToDTO(paper, {
        liked: states.some((s) => s.type === "LIKE"),
        bookmarked: states.some((s) => s.type === "BOOKMARK"),
        dismissed: states.some((s) => s.type === "DISMISS"),
      });
    });
  }

  /**
   * 保留供单测与兼容校验的打分代理方法。
   */
  public computeSeededJitter(paperId: string, refreshSeed: string): number {
    return this.fineRanker.computeSeededJitter(paperId, refreshSeed);
  }

  private resolveTimeRangeDate(range: TimeRangeFilter): Date | null {
    const now = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;
    switch (range) {
      case "7d":
        return new Date(now - 7 * dayMs);
      case "30d":
        return new Date(now - 30 * dayMs);
      case "90d":
        return new Date(now - 90 * dayMs);
      case "1y":
        return new Date(now - 365 * dayMs);
      default:
        return null;
    }
  }

  private mapPaperToDTO(
    paper: {
      id: string;
      externalId: string;
      doi: string | null;
      arxivId: string | null;
      source: string;
      sourceType: string;
      title: string;
      cardHeadline: string;
      oneLineSummary: string;
      highlightsJson: string;
      abstract: string;
      authorsJson: string;
      journal: string;
      publishedAt: Date;
      url: string;
      pdfUrl: string | null;
      citationCount: number;
      likeCount: number;
      bookmarkCount: number;
      tags: Array<{
        confidence: number;
        tag: {
          id: string;
          slug: string;
          shortName: string;
          name: string;
          colorToken: string;
        };
      }>;
    },
    userState: { liked: boolean; bookmarked: boolean; dismissed: boolean }
  ): PaperCardDTO {
    return {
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
      userState,
    };
  }
}
