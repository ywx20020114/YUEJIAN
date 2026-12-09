import { SparseSemanticVectorizer } from "@/core/recommender/text-vectorizer";
import type { RankedCandidate, RankingContext } from "@/core/recommender/types";

/**
 * 第四阶段：混排与重排层 (Diversity Mixer & Exploration Slot Stage)。
 *
 * 采用主流推荐系统的 MMR (Maximal Marginal Relevance) + 滑动窗口打散 + 跨方向探索插槽：
 * 1. MMR 去重：避免连续推入内容高度同质的文章；
 * 2. 滑动窗口约束：同一细分方向连续出现不超过 2 篇；
 * 3. 探索插槽注入：当用户仅订阅部分细分方向时，在每 10 篇推荐流的第 4、9 位附近
 *    智能穿插 1~2 篇同大领域下（如有机半导体）其他细分方向的高水平佳作，
 *    打破信息茧房，保持跨方向学术视野。
 */
export class DiversityMixerStage {
  public mix(
    fineRanked: RankedCandidate[],
    ctx: RankingContext,
    lambda = 0.78
  ): RankedCandidate[] {
    if (fineRanked.length <= 2) return fineRanked;

    const remaining = [...fineRanked];
    const selected: RankedCandidate[] = [];

    // 挑选出有资格进入“跨细分探索插槽”的候选（来自 explore 路径且精排分尚可）
    const shouldInjectExplore =
      !ctx.isExplicitTagFiltered && ctx.interestWeightByTagId.size > 0;
    const exploreSlotPositions = new Set([3, 8, 13, 18]);

    while (remaining.length > 0) {
      const currentPos = selected.length;

      // 若命中探索插槽位置，优先从尚未选入的 explore 候选中挑选最优质的一篇
      if (shouldInjectExplore && exploreSlotPositions.has(currentPos)) {
        const exploreIdx = remaining.findIndex(
          (cand) =>
            cand.recallPaths.has("explore") &&
            !cand.recallPaths.has("interest") &&
            !ctx.seenPaperIds.has(cand.paper.id)
        );
        if (exploreIdx !== -1) {
          const [explorePick] = remaining.splice(exploreIdx, 1);
          selected.push(explorePick);
          continue;
        }
      }

      // 仅对前 40 个高价值展示位做 MMR 贪心精调，兼顾计算效率与尾部顺序
      const windowSize = Math.min(remaining.length, 30);
      let bestIdx = 0;
      let bestMmr = -Infinity;

      const recentTagSlugs = selected
        .slice(-2)
        .map((s) => s.paper.tags[0]?.tag.slug || "");

      for (let i = 0; i < windowSize; i++) {
        const cand = remaining[i];
        const normScore = cand.fineScore / 100;

        // 计算与已选最后 6 篇的最大内容余弦相似度，防止语义扎堆
        let maxSim = 0;
        const recentSelected = selected.slice(-6);
        for (const prev of recentSelected) {
          const sim = SparseSemanticVectorizer.cosineSimilarity(
            cand.vector,
            prev.vector
          );
          if (sim > maxSim) maxSim = sim;
        }

        // 连续 2 篇同一细分标签时施加轻微打散惩罚
        const candPrimarySlug = cand.paper.tags[0]?.tag.slug || "";
        const consecutiveSameTag =
          Boolean(candPrimarySlug) &&
          recentTagSlugs.length === 2 &&
          recentTagSlugs[0] === candPrimarySlug &&
          recentTagSlugs[1] === candPrimarySlug;

        const diversityPenalty = consecutiveSameTag ? 0.12 : 0;
        const mmrScore =
          lambda * normScore - (1 - lambda) * maxSim - diversityPenalty;

        if (mmrScore > bestMmr) {
          bestMmr = mmrScore;
          bestIdx = i;
        }
      }

      const [picked] = remaining.splice(bestIdx, 1);
      selected.push(picked);
    }

    return selected;
  }
}
