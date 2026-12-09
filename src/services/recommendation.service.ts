import type { IRecommendationEngine } from "@/core/interfaces";
import { safeJsonParseArray } from "@/lib/json";
import { prisma } from "@/lib/prisma";
import type {
  PaperCardDTO,
  PaperFeedQuery,
  PaperFeedResult,
  PaperSource,
  PaperSourceType,
  TimeRangeFilter,
} from "@/types/domain";

/**
 * 可解释的多因子加权文献推荐引擎。
 *
 * 推荐打分公式（满分 100）：
 * 1. 兴趣标签匹配度（最高 55 分）：结合用户对标签的权重与论文在该标签下的分类置信度；
 * 2. 时效性衰减（最高 25 分）：采用指数衰减 `25 * exp(-daysOld / 45)`，保证科研前沿优先；
 * 3. 学术与社区热度（最高 15 分）：融合平台点赞、收藏与外部引用量 `log1p(...)`；
 * 4. 隐式正反馈加权（最高 5 分）：根据用户历史点赞/收藏过的标签给予微调加分。
 *
 * 扩展性说明：
 * 后续用户量与文献库突破 10 万级时，可将候选取回逻辑替换为 pgvector 向量召回，
 * 保持 `IRecommendationEngine` 接口契约不变，前端与 API 零改动。
 */
export class WeightedRecommendationEngine implements IRecommendationEngine {
  public async getFeed(query: PaperFeedQuery): Promise<PaperFeedResult> {
    const page = Math.max(1, query.page ?? 1);
    const pageSize = Math.min(50, Math.max(1, query.pageSize ?? 16));
    const sortMode = query.sort ?? "recommended";

    const publishedAfter = this.resolveTimeRangeDate(query.timeRange ?? "all");

    // 1. 拉取用户兴趣标签及历史交互状态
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

    const interestWeightByTagId = new Map<string, { weight: number; shortName: string }>();
    for (const ui of userInterests) {
      interestWeightByTagId.set(ui.tagId, {
        weight: ui.weight,
        shortName: ui.tag.shortName,
      });
    }

    const likedPaperIds = new Set<string>();
    const bookmarkedPaperIds = new Set<string>();
    const dismissedPaperIds = new Set<string>();
    const implicitTagAffinity = new Map<string, number>();

    for (const inter of userInteractions) {
      if (inter.type === "LIKE") likedPaperIds.add(inter.paperId);
      if (inter.type === "BOOKMARK") bookmarkedPaperIds.add(inter.paperId);
      if (inter.type === "DISMISS") dismissedPaperIds.add(inter.paperId);

      if (inter.type === "LIKE" || inter.type === "BOOKMARK") {
        const boost = inter.type === "BOOKMARK" ? 1.5 : 1.0;
        for (const pt of inter.paper.tags) {
          implicitTagAffinity.set(
            pt.tagId,
            (implicitTagAffinity.get(pt.tagId) ?? 0) + boost * pt.confidence
          );
        }
      }
    }

    // 2. 构建基础结构化过滤条件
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

    const candidates = await prisma.paper.findMany({
      where: whereConditions.length > 0 ? { AND: whereConditions } : undefined,
      include: {
        tags: {
          include: { tag: true },
          orderBy: { confidence: "desc" },
        },
      },
      orderBy: [{ publishedAt: "desc" }],
      take: 300,
    });

    // 3. 计算推荐评分并映射为前端卡片 DTO（支持 seenIds 降权与 refreshSeed 换一批探索）
    const nowMs = Date.now();
    const seenSet = new Set(query.seenIds ?? []);
    const refreshSeed = query.refreshSeed?.trim() || "";

    const scoredItems = candidates.map((paper) => {
      const dto = this.mapPaperToDTO(paper, {
        liked: likedPaperIds.has(paper.id),
        bookmarked: bookmarkedPaperIds.has(paper.id),
        dismissed: dismissedPaperIds.has(paper.id),
      });

      const { score, reason } = this.computeRecommendationScore(
        paper,
        interestWeightByTagId,
        implicitTagAffinity,
        nowMs
      );

      const isSeen = seenSet.has(paper.id);
      const jitter = refreshSeed ? this.computeSeededJitter(paper.id, refreshSeed) : 0;
      const finalScore = Number(
        Math.max(0, score + jitter - (isSeen ? 45 : 0)).toFixed(1)
      );

      dto.recommendationScore = finalScore;
      dto.recommendationReason = reason;
      return dto;
    });

    // 4. 按用户选择的排序模式进行排序
    scoredItems.sort((a, b) => {
      if (sortMode === "latest") {
        return new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime();
      }
      if (sortMode === "popular") {
        const popA = a.likeCount * 2 + a.bookmarkCount * 3 + a.citationCount;
        const popB = b.likeCount * 2 + b.bookmarkCount * 3 + b.citationCount;
        return popB - popA;
      }
      // 默认推荐流：推荐分优先，同分按最新时间
      const scoreDiff = (b.recommendationScore ?? 0) - (a.recommendationScore ?? 0);
      if (Math.abs(scoreDiff) > 0.2) return scoreDiff;
      return new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime();
    });

    const total = scoredItems.length;
    const startIdx = (page - 1) * pageSize;
    const items = scoredItems.slice(startIdx, startIdx + pageSize);

    return {
      items,
      total,
      page,
      pageSize,
      hasMore: startIdx + items.length < total,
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
   * 公开纯函数：计算单篇文献的可解释推荐分（便于单元测试与参数调优）。
   */
  public computeRecommendationScore(
    paper: {
      publishedAt: Date;
      likeCount: number;
      bookmarkCount: number;
      citationCount: number;
      tags: Array<{ tagId: string; confidence: number; tag: { shortName: string } }>;
    },
    interestWeightByTagId: Map<string, { weight: number; shortName: string }>,
    implicitTagAffinity: Map<string, number>,
    nowMs = Date.now()
  ): { score: number; reason?: string } {
    // A. 兴趣标签匹配度（最高 55 分）
    let tagScoreRaw = 0;
    let bestMatchedLabel = "";
    let bestTagContribution = 0;

    if (interestWeightByTagId.size > 0) {
      for (const pt of paper.tags) {
        const userPref = interestWeightByTagId.get(pt.tagId);
        if (!userPref) continue;
        const contribution = userPref.weight * pt.confidence;
        tagScoreRaw += contribution;
        if (contribution > bestTagContribution) {
          bestTagContribution = contribution;
          bestMatchedLabel = userPref.shortName;
        }
      }
    } else {
      // 未登录或未选兴趣时给予温和基础分
      tagScoreRaw = 0.65;
    }

    const interestScore = Math.min(55, tagScoreRaw * 35);

    // B. 时效性衰减（最高 25 分，半衰期约 45 天）
    const daysOld = Math.max(
      0,
      (nowMs - paper.publishedAt.getTime()) / (1000 * 60 * 60 * 24)
    );
    const recencyScore = 25 * Math.exp(-daysOld / 45);

    // C. 学术与社区热度（最高 15 分）
    const popularitySignal =
      paper.likeCount * 2 + paper.bookmarkCount * 3 + paper.citationCount * 0.25;
    const popularityScore = Math.min(15, Math.log1p(popularitySignal) * 3.5);

    // D. 隐式正反馈加权（最高 5 分）
    let implicitRaw = 0;
    for (const pt of paper.tags) {
      implicitRaw += implicitTagAffinity.get(pt.tagId) ?? 0;
    }
    const implicitScore = Math.min(5, implicitRaw * 1.2);

    const total = Number(
      Math.min(100, interestScore + recencyScore + popularityScore + implicitScore).toFixed(1)
    );

    let reason: string | undefined;
    if (bestMatchedLabel) {
      reason = `命中兴趣 · ${bestMatchedLabel}`;
    } else if (daysOld <= 14) {
      reason = "近期前沿速递";
    } else if (paper.citationCount >= 20 || paper.bookmarkCount >= 5) {
      reason = "领域高关注度";
    }

    return { score: total, reason };
  }

  /**
   * 基于 FNV-1a 哈希生成稳定的 [0, 6.0] 探索扰动分，
   * 确保下拉刷新“换一批”在保持相关性的同时每次呈现新排序。
   */
  public computeSeededJitter(paperId: string, refreshSeed: string): number {
    const input = `${paperId}:${refreshSeed}`;
    let hash = 2166136261;
    for (let i = 0; i < input.length; i++) {
      hash ^= input.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    const normalized = (hash >>> 0) / 4294967295;
    return Number((normalized * 6).toFixed(2));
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
