import { SparseSemanticVectorizer } from "@/core/recommender/text-vectorizer";
import type {
  InternalPaperEntity,
  RankingContext,
  RecallPath,
  RecalledCandidate,
} from "@/core/recommender/types";
import { JournalTierEvaluator } from "@/core/recommender/venue-tier";

/**
 * 第一阶段：多路召回层 (Multi-Path Recall Stage)。
 *
 * 4 条独立召回通道并行工作并按论文 ID 去重合并：
 * 1. 兴趣标签召回 (interest)：精准匹配用户订阅的研究方向标签；
 * 2. 收藏相似召回 (bookmark_sim)：基于用户收藏夹质心向量余弦相似度与关联标签召回；
 * 3. 高刊前沿热点召回 (trending)：高水平期刊（Tier S/A/B）与近期高关注度新文献；
 * 4. 大领域跨细分探索召回 (explore)：同一级学科（如有机半导体）下非订阅细分方向的优质文献。
 */
export class MultiPathRecallStage {
  public recall(
    eligiblePapers: InternalPaperEntity[],
    vectorsByPaperId: Map<string, Map<string, number>>,
    ctx: RankingContext
  ): RecalledCandidate[] {
    const recalledMap = new Map<string, RecalledCandidate>();

    const upsertCandidate = (paper: InternalPaperEntity, path: RecallPath) => {
      const existing = recalledMap.get(paper.id);
      if (existing) {
        existing.recallPaths.add(path);
        return;
      }
      recalledMap.set(paper.id, {
        paper,
        recallPaths: new Set([path]),
        coarseScore: 0,
        vector: vectorsByPaperId.get(paper.id) ?? new Map(),
        venueInfo: JournalTierEvaluator.evaluate(paper.journal, paper.sourceType),
      });
    };

    const hasExplicitInterests = ctx.interestWeightByTagId.size > 0;
    const hasBookmarkCentroid = ctx.bookmarkCentroidVector.size > 0;

    for (const paper of eligiblePapers) {
      const daysOld = Math.max(
        0,
        (ctx.nowMs - paper.publishedAt.getTime()) / (1000 * 60 * 60 * 24)
      );
      const venue = JournalTierEvaluator.evaluate(paper.journal, paper.sourceType);
      const vector = vectorsByPaperId.get(paper.id) ?? new Map();

      // 通道 1：用户显式兴趣标签召回
      let matchesUserInterest = false;
      let sharesSameBroadCategory = false;

      for (const pt of paper.tags) {
        if (ctx.interestWeightByTagId.has(pt.tagId)) {
          matchesUserInterest = true;
        }
        if (ctx.userCategories.has(pt.tag.category)) {
          sharesSameBroadCategory = true;
        }
      }

      if (matchesUserInterest || !hasExplicitInterests) {
        upsertCandidate(paper, "interest");
      }

      // 通道 2：与用户收藏语义相似内容召回
      if (hasBookmarkCentroid && !ctx.bookmarkedPaperIds.has(paper.id)) {
        const sim = SparseSemanticVectorizer.cosineSimilarity(
          vector,
          ctx.bookmarkCentroidVector
        );
        const sharesImplicitTag = paper.tags.some(
          (pt) => (ctx.implicitTagAffinity.get(pt.tagId) ?? 0) > 0
        );
        if (sim >= 0.08 || sharesImplicitTag) {
          upsertCandidate(paper, "bookmark_sim");
        }
      }

      // 通道 3：最新前沿 / 高水平期刊热点召回
      const isTrendingOrPrestige =
        daysOld <= 45 ||
        venue.tier === "S" ||
        venue.tier === "A" ||
        paper.citationCount >= 10 ||
        paper.bookmarkCount >= 5;
      if (isTrendingOrPrestige) {
        upsertCandidate(paper, "trending");
      }

      // 通道 4：同大类（如有机半导体）但非用户订阅细分领域的探索召回
      if (
        hasExplicitInterests &&
        !matchesUserInterest &&
        (sharesSameBroadCategory || ctx.userCategories.size === 0)
      ) {
        upsertCandidate(paper, "explore");
      }
    }

    return Array.from(recalledMap.values());
  }
}
