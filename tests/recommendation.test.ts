import { describe, expect, it } from "vitest";
import { WeightedRecommendationEngine } from "@/services/recommendation.service";

describe("WeightedRecommendationEngine", () => {
  const engine = new WeightedRecommendationEngine();
  const now = new Date("2026-12-09T00:00:00Z").getTime();

  it("命中用户兴趣标签的新文献得分应显著高于未命中的旧文献", () => {
    const userInterests = new Map([
      ["tag-opv", { weight: 1.0, shortName: "OPV 光伏" }],
    ]);
    const implicit = new Map<string, number>();

    const matchedRecent = engine.computeRecommendationScore(
      {
        publishedAt: new Date("2026-12-07T00:00:00Z"),
        likeCount: 10,
        bookmarkCount: 8,
        citationCount: 12,
        tags: [{ tagId: "tag-opv", confidence: 0.95, tag: { shortName: "OPV 光伏" } }],
      },
      userInterests,
      implicit,
      now
    );

    const unmatchedOld = engine.computeRecommendationScore(
      {
        publishedAt: new Date("2026-06-01T00:00:00Z"),
        likeCount: 10,
        bookmarkCount: 8,
        citationCount: 12,
        tags: [{ tagId: "tag-ote", confidence: 0.95, tag: { shortName: "有机热电" } }],
      },
      userInterests,
      implicit,
      now
    );

    expect(matchedRecent.score).toBeGreaterThan(unmatchedOld.score + 30);
    expect(matchedRecent.reason).toBe("命中兴趣 · OPV 光伏");
  });

  it("总分应稳定限制在 [0, 100] 区间内", () => {
    const userInterests = new Map([
      ["t1", { weight: 2.0, shortName: "OPV" }],
      ["t2", { weight: 2.0, shortName: "OFET" }],
    ]);
    const implicit = new Map([
      ["t1", 10],
      ["t2", 10],
    ]);

    const result = engine.computeRecommendationScore(
      {
        publishedAt: new Date(now),
        likeCount: 5000,
        bookmarkCount: 5000,
        citationCount: 5000,
        tags: [
          { tagId: "t1", confidence: 1, tag: { shortName: "OPV" } },
          { tagId: "t2", confidence: 1, tag: { shortName: "OFET" } },
        ],
      },
      userInterests,
      implicit,
      now
    );

    expect(result.score).toBeLessThanOrEqual(100);
    expect(result.score).toBeGreaterThanOrEqual(0);
  });

  it("computeSeededJitter 应对同一篇论文在不同刷新种子下给出可控探索扰动", () => {
    const jitterA = engine.computeSeededJitter("paper_001", "seed_100");
    const jitterB = engine.computeSeededJitter("paper_001", "seed_200");
    const jitterARepeat = engine.computeSeededJitter("paper_001", "seed_100");

    expect(jitterA).toBe(jitterARepeat);
    expect(jitterA).toBeGreaterThanOrEqual(0);
    expect(jitterA).toBeLessThanOrEqual(6);
    expect(jitterB).toBeGreaterThanOrEqual(0);
    expect(jitterB).toBeLessThanOrEqual(6);
  });
});
