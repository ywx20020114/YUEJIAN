import { describe, expect, it } from "vitest";
import { WeightedRecommendationEngine } from "@/services/recommendation.service";

describe("WeightedRecommendationEngine", () => {
  const engine = new WeightedRecommendationEngine();

  it("computeSeededJitter 应对同一篇论文在不同刷新种子下给出可控探索扰动", () => {
    const jitterA = engine.computeSeededJitter("paper_001", "seed_100");
    const jitterB = engine.computeSeededJitter("paper_001", "seed_200");
    const jitterARepeat = engine.computeSeededJitter("paper_001", "seed_100");

    expect(jitterA).toBe(jitterARepeat);
    expect(jitterA).toBeGreaterThanOrEqual(0);
    expect(jitterA).toBeLessThanOrEqual(5.5);
    expect(jitterB).toBeGreaterThanOrEqual(0);
    expect(jitterB).toBeLessThanOrEqual(5.5);
  });
});
