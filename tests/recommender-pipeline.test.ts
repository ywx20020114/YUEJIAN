import { describe, expect, it } from "vitest";
import { CoarseRankerStage } from "@/core/recommender/coarse-ranker";
import { FineRankerStage } from "@/core/recommender/fine-ranker";
import { DiversityMixerStage } from "@/core/recommender/mixer";
import { MultiPathRecallStage } from "@/core/recommender/recall";
import { SparseSemanticVectorizer } from "@/core/recommender/text-vectorizer";
import type { InternalPaperEntity, RankingContext } from "@/core/recommender/types";
import { JournalTierEvaluator } from "@/core/recommender/venue-tier";

function makeMockPaper(overrides: Partial<InternalPaperEntity> & { id: string }): InternalPaperEntity {
  return {
    externalId: `ext:${overrides.id}`,
    doi: null,
    arxivId: null,
    source: "CROSSREF",
    sourceType: "JOURNAL",
    title: "Organic Semiconductor Device",
    cardHeadline: "测试标题",
    oneLineSummary: "测试摘要",
    highlightsJson: "[]",
    abstract: "Charge transport in conjugated polymer organic semiconductor films.",
    authorsJson: '["A. Author"]',
    journal: "Organic Electronics",
    publishedAt: new Date("2026-12-08T00:00:00Z"),
    url: "https://example.com",
    pdfUrl: null,
    citationCount: 5,
    likeCount: 2,
    bookmarkCount: 1,
    tags: [
      {
        tagId: "t-opv",
        confidence: 0.9,
        tag: {
          id: "t-opv",
          slug: "opv",
          shortName: "OPV 光伏",
          name: "有机太阳能电池 (OPV)",
          category: "有机半导体",
          colorToken: "amber",
        },
      },
    ],
    ...overrides,
  };
}

describe("4-Stage Recommendation Pipeline (Recall -> Coarse -> Fine -> Mixer)", () => {
  const nowMs = new Date("2026-12-09T00:00:00Z").getTime();

  it("JournalTierEvaluator 应准确识别顶刊 Tier S/A/B 与预印本", () => {
    expect(JournalTierEvaluator.evaluate("Nature Materials", "JOURNAL").tier).toBe("S");
    expect(JournalTierEvaluator.evaluate("Adv Mater", "JOURNAL").tier).toBe("A");
    expect(JournalTierEvaluator.evaluate("ACS Appl. Mater. Interfaces", "JOURNAL").tier).toBe("B");
    expect(JournalTierEvaluator.evaluate("arXiv · cond-mat.mtrl-sci", "PREPRINT").tier).toBe("PREPRINT");
  });

  it("精排应同时满足：最新优先、标签更相关优先、顶刊优先、收藏语义相似优先", () => {
    const bookmarkedPaper = makeMockPaper({
      id: "saved-y6",
      title: "Asymmetric Non-Fullerene Acceptor Y6 with Alkylsilyl Side Chains in OPV",
      abstract: "Y6 PM6 bulk heterojunction organic solar cells non-radiative recombination",
    });

    const pTopMatch = makeMockPaper({
      id: "p-top-match",
      title: "Alkylsilyl-Substituted Y6 Acceptor for 19.8% Efficiency Organic Solar Cells",
      abstract: "PM6 Y6 non-fullerene acceptor achieves low energy loss in bulk heterojunction.",
      journal: "Nature Materials",
      publishedAt: new Date("2026-12-08T00:00:00Z"),
    });

    const pOldLowVenue = makeMockPaper({
      id: "p-old-low",
      title: "General Polymer Coating Study",
      abstract: "Basic spin coating characterization of thin films.",
      journal: "Regional Materials Journal",
      publishedAt: new Date("2025-02-01T00:00:00Z"),
      tags: [
        {
          tagId: "t-opv",
          confidence: 0.4,
          tag: pTopMatch.tags[0].tag,
        },
      ],
    });

    const docs = [bookmarkedPaper, pTopMatch, pOldLowVenue].map((p) => ({
      id: p.id,
      title: p.title,
      abstract: p.abstract,
      tagSlugs: p.tags.map((t) => t.tag.slug),
    }));
    const vectors = SparseSemanticVectorizer.buildCorpusVectors(docs);
    const centroid = SparseSemanticVectorizer.buildWeightedCentroid([
      { vector: vectors.get("saved-y6")!, weight: 1.5 },
    ]);

    const ctx: RankingContext = {
      nowMs,
      interestWeightByTagId: new Map([
        ["t-opv", { weight: 1.0, shortName: "OPV 光伏", category: "有机半导体" }],
      ]),
      userCategories: new Set(["有机半导体"]),
      implicitTagAffinity: new Map([["t-opv", 1.5]]),
      bookmarkCentroidVector: centroid,
      likedPaperIds: new Set(),
      bookmarkedPaperIds: new Set(["saved-y6"]),
      dismissedPaperIds: new Set(),
      seenPaperIds: new Set(),
      refreshSeed: "",
      isExplicitTagFiltered: false,
    };

    const recall = new MultiPathRecallStage();
    const coarse = new CoarseRankerStage();
    const fine = new FineRankerStage();

    const recalled = recall.recall([pTopMatch, pOldLowVenue], vectors, ctx);
    const pruned = coarse.rankAndPrune(recalled, ctx, 50);
    const ranked = fine.rank(pruned, ctx);

    expect(ranked[0].paper.id).toBe("p-top-match");
    expect(ranked[0].fineScore).toBeGreaterThan(ranked[1].fineScore + 25);
    expect(ranked[0].featureBreakdown.bookmarkSimilarity).toBeGreaterThan(
      ranked[1].featureBreakdown.bookmarkSimilarity
    );
    expect(ranked[0].featureBreakdown.venuePrestige).toBeGreaterThan(
      ranked[1].featureBreakdown.venuePrestige
    );
  });

  it("混排阶段应在订阅领域之外穿插同大类其他细分方向的探索佳作", () => {
    const subscribedTag = {
      tagId: "t-opv",
      confidence: 0.95,
      tag: {
        id: "t-opv",
        slug: "opv",
        shortName: "OPV 光伏",
        name: "有机太阳能电池 (OPV)",
        category: "有机半导体",
        colorToken: "amber",
      },
    };
    const otherSubfieldTag = {
      tagId: "t-oect",
      confidence: 0.96,
      tag: {
        id: "t-oect",
        slug: "oect",
        shortName: "OECT 生物电子",
        name: "有机电化学晶体管 (OECT)",
        category: "有机半导体",
        colorToken: "emerald",
      },
    };

    const papers: InternalPaperEntity[] = [
      ...Array.from({ length: 6 }, (_, i) =>
        makeMockPaper({
          id: `opv-${i}`,
          title: `Organic Solar Cell Study ${i}`,
          journal: "Advanced Materials",
          tags: [subscribedTag],
        })
      ),
      makeMockPaper({
        id: "explore-oect-1",
        title: "Nature Materials Breakthrough in Mixed Ionic-Electronic OECTs",
        abstract: "PEDOT:PSS transconductance neuromorphic bioelectronics.",
        journal: "Nature Materials",
        tags: [otherSubfieldTag],
      }),
    ];

    const vectors = SparseSemanticVectorizer.buildCorpusVectors(
      papers.map((p) => ({
        id: p.id,
        title: p.title,
        abstract: p.abstract,
        tagSlugs: p.tags.map((t) => t.tag.slug),
      }))
    );

    const ctx: RankingContext = {
      nowMs,
      interestWeightByTagId: new Map([
        ["t-opv", { weight: 1.0, shortName: "OPV 光伏", category: "有机半导体" }],
      ]),
      userCategories: new Set(["有机半导体"]),
      implicitTagAffinity: new Map(),
      bookmarkCentroidVector: new Map(),
      likedPaperIds: new Set(),
      bookmarkedPaperIds: new Set(),
      dismissedPaperIds: new Set(),
      seenPaperIds: new Set(),
      refreshSeed: "",
      isExplicitTagFiltered: false,
    };

    const recalled = new MultiPathRecallStage().recall(papers, vectors, ctx);
    const pruned = new CoarseRankerStage().rankAndPrune(recalled, ctx, 50);
    const ranked = new FineRankerStage().rank(pruned, ctx);
    const mixed = new DiversityMixerStage().mix(ranked, ctx);

    const explorePos = mixed.findIndex((m) => m.paper.id === "explore-oect-1");
    expect(explorePos).toBeGreaterThanOrEqual(0);
    expect(explorePos).toBeLessThanOrEqual(4);
    expect(mixed[explorePos].dto.recommendationReason).toContain("跨方向发现");
  });
});
