import { SparseSemanticVectorizer } from "@/core/recommender/text-vectorizer";
import type {
  RankedCandidate,
  RankingContext,
  RecalledCandidate,
} from "@/core/recommender/types";
import { safeJsonParseArray } from "@/lib/json";
import type { PaperCardDTO, PaperSource, PaperSourceType } from "@/types/domain";

/**
 * 第三阶段：精排层 (Fine Ranking Stage)。
 *
 * 融合 5 维可解释特征进行精确打分（满分 100）：
 * 1. 最新文献时效性（28 分）：双尺度指数衰减，兼顾 14 天极速前沿与 60 天经典窗口；
 * 2. 标签精准匹配度（26 分）：用户兴趣权重 × 分类置信度 + 多标签覆盖增益；
 * 3. 期刊/会议水平与学术热度（20 分）：72% 期刊 Tier 等级（S/A/B/C）+ 28% 引用/收藏对数热度；
 * 4. 用户收藏语义相似度（18 分）：75% 收藏夹质心 TF-IDF 余弦相似度 + 25% 收藏标签隐式偏好；
 * 5. 跨细分方向发现增益（8 分）：鼓励同大领域下高水平或极新鲜的非订阅细分佳作进入视野。
 */
export class FineRankerStage {
  public rank(
    candidates: RecalledCandidate[],
    ctx: RankingContext
  ): RankedCandidate[] {
    const ranked: RankedCandidate[] = [];

    for (const candidate of candidates) {
      const { paper, recallPaths, vector, venueInfo } = candidate;

      // 1. 最新文献时效性 [0, 1]
      const daysOld = Math.max(
        0,
        (ctx.nowMs - paper.publishedAt.getTime()) / (1000 * 60 * 60 * 24)
      );
      const recency =
        0.65 * Math.exp(-daysOld / 14) + 0.35 * Math.exp(-daysOld / 60);

      // 2. 标签相关性 [0, 1]
      let tagRelevance = 0;
      let bestMatchedTagName = "";
      let bestTagContrib = 0;

      if (ctx.interestWeightByTagId.size > 0) {
        let accum = 0;
        for (const pt of paper.tags) {
          const pref = ctx.interestWeightByTagId.get(pt.tagId);
          if (!pref) continue;
          const contrib = pref.weight * pt.confidence;
          accum += contrib;
          if (contrib > bestTagContrib) {
            bestTagContrib = contrib;
            bestMatchedTagName = pref.shortName;
          }
        }
        // 使用平滑饱和映射，命中 1 个高置信标签约 0.72，命中多个核心标签接近 1.0
        tagRelevance = Math.min(1, 1 - Math.exp(-accum * 1.35));
      } else {
        tagRelevance = 0.55;
      }

      // 3. 期刊/会议水平 + 社区/引用影响力 [0, 1]
      const impactRaw =
        paper.citationCount * 0.35 + paper.bookmarkCount * 2.5 + paper.likeCount * 1.5;
      const impactNorm = Math.min(1, Math.log1p(impactRaw) / Math.log1p(80));
      const venuePrestige = 0.72 * venueInfo.score + 0.28 * impactNorm;

      // 4. 与用户收藏文章的相关性 [0, 1]
      const bookmarkCosine =
        ctx.bookmarkCentroidVector.size > 0
          ? SparseSemanticVectorizer.cosineSimilarity(vector, ctx.bookmarkCentroidVector)
          : 0;

      let implicitRaw = 0;
      for (const pt of paper.tags) {
        implicitRaw += ctx.implicitTagAffinity.get(pt.tagId) ?? 0;
      }
      const implicitNorm = Math.min(1, implicitRaw / 3.0);
      const bookmarkSimilarity =
        ctx.bookmarkCentroidVector.size > 0
          ? Math.min(1, 0.75 * Math.min(1, bookmarkCosine * 2.2) + 0.25 * implicitNorm)
          : implicitNorm;

      // 5. 同大领域跨细分探索加分 [0, 1]
      const isExploreOnly =
        recallPaths.has("explore") && !bestMatchedTagName && ctx.interestWeightByTagId.size > 0;
      const exploreBonus =
        isExploreOnly && (venueInfo.score >= 0.65 || daysOld <= 21)
          ? Math.min(1, 0.5 * venueInfo.score + 0.5 * recency)
          : 0;

      const baseScore =
        28 * recency +
        26 * tagRelevance +
        20 * venuePrestige +
        18 * bookmarkSimilarity +
        8 * exploreBonus;

      const jitter = ctx.refreshSeed
        ? this.computeSeededJitter(paper.id, ctx.refreshSeed)
        : 0;
      const seenPenalty = ctx.seenPaperIds.has(paper.id) ? 45 : 0;

      const fineScore = Number(
        Math.max(0, Math.min(100, baseScore + jitter - seenPenalty)).toFixed(1)
      );

      // 生成可解释推荐理由
      const reason = this.resolveReason({
        bookmarkSimilarity,
        venueInfo,
        recency,
        isExploreOnly,
        bestMatchedTagName,
        primaryTagShortName: paper.tags[0]?.tag.shortName,
      });

      const dto = this.toDTO(paper, ctx, venueInfo.tier);
      dto.recommendationScore = fineScore;
      dto.recommendationReason = reason;

      ranked.push({
        ...candidate,
        fineScore,
        featureBreakdown: {
          recency: Number(recency.toFixed(3)),
          tagRelevance: Number(tagRelevance.toFixed(3)),
          venuePrestige: Number(venuePrestige.toFixed(3)),
          bookmarkSimilarity: Number(bookmarkSimilarity.toFixed(3)),
          exploreBonus: Number(exploreBonus.toFixed(3)),
        },
        dto,
      });
    }

    return ranked.sort((a, b) => b.fineScore - a.fineScore);
  }

  public computeSeededJitter(paperId: string, refreshSeed: string): number {
    const input = `${paperId}:${refreshSeed}`;
    let hash = 2166136261;
    for (let i = 0; i < input.length; i++) {
      hash ^= input.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    const normalized = (hash >>> 0) / 4294967295;
    return Number((normalized * 5.5).toFixed(2));
  }

  private resolveReason(params: {
    bookmarkSimilarity: number;
    venueInfo: { tier: string; label: string };
    recency: number;
    isExploreOnly: boolean;
    bestMatchedTagName: string;
    primaryTagShortName?: string;
  }): string {
    if (params.bookmarkSimilarity >= 0.42) {
      return "与你的收藏高度相关";
    }
    if (params.isExploreOnly && params.primaryTagShortName) {
      return `跨方向发现 · ${params.primaryTagShortName}`;
    }
    if (
      (params.venueInfo.tier === "S" || params.venueInfo.tier === "A") &&
      params.recency >= 0.45
    ) {
      return `${params.venueInfo.label}前沿`;
    }
    if (params.bestMatchedTagName) {
      return `命中兴趣 · ${params.bestMatchedTagName}`;
    }
    if (params.recency >= 0.6) {
      return "最新前沿速递";
    }
    return params.venueInfo.label;
  }

  private toDTO(
    paper: RecalledCandidate["paper"],
    ctx: RankingContext,
    venueTier: "S" | "A" | "B" | "C" | "PREPRINT"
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
      venueTier,
      tags: paper.tags.map((pt) => ({
        id: pt.tag.id,
        slug: pt.tag.slug,
        shortName: pt.tag.shortName,
        name: pt.tag.name,
        colorToken: pt.tag.colorToken,
        confidence: pt.confidence,
      })),
      userState: {
        liked: ctx.likedPaperIds.has(paper.id),
        bookmarked: ctx.bookmarkedPaperIds.has(paper.id),
        dismissed: ctx.dismissedPaperIds.has(paper.id),
      },
    };
  }
}
