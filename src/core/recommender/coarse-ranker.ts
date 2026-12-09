import type { RankingContext, RecalledCandidate } from "@/core/recommender/types";

/**
 * 第二阶段：粗排层 (Coarse Ranking Stage)。
 *
 * 在毫秒级时间复杂度 O(N) 内使用轻量特征过滤海量召回池，
 * 截断保留 Top-K（默认 120 篇）高质量候选送入精排层。
 */
export class CoarseRankerStage {
  public rankAndPrune(
    candidates: RecalledCandidate[],
    ctx: RankingContext,
    topK = 120
  ): RecalledCandidate[] {
    for (const candidate of candidates) {
      const { paper, recallPaths, venueInfo } = candidate;

      const daysOld = Math.max(
        0,
        (ctx.nowMs - paper.publishedAt.getTime()) / (1000 * 60 * 60 * 24)
      );
      const fastRecency = Math.exp(-daysOld / 35);

      let fastTagMatch = 0;
      if (ctx.interestWeightByTagId.size > 0) {
        for (const pt of paper.tags) {
          const pref = ctx.interestWeightByTagId.get(pt.tagId);
          if (pref) {
            fastTagMatch = Math.max(fastTagMatch, Math.min(1, pref.weight * pt.confidence));
          }
        }
      } else {
        fastTagMatch = 0.5;
      }

      // 多路召回命中加分（同时命中兴趣、收藏相似与高刊热点的文献显著优先）
      const multiPathBonus = Math.min(1, recallPaths.size / 3);
      const seenPenalty = ctx.seenPaperIds.has(paper.id) ? 0.45 : 0;

      candidate.coarseScore = Number(
        (
          0.32 * fastRecency +
          0.30 * fastTagMatch +
          0.22 * venueInfo.score +
          0.16 * multiPathBonus -
          seenPenalty
        ).toFixed(4)
      );
    }

    return [...candidates]
      .sort((a, b) => b.coarseScore - a.coarseScore)
      .slice(0, topK);
  }
}
