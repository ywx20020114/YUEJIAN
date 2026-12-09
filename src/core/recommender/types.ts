import type { PaperCardDTO } from "@/types/domain";

/**
 * 多路召回通道标识。
 * - interest: 用户显式订阅兴趣标签召回
 * - bookmark_sim: 与用户收藏夹内容语义相似召回
 * - trending: 最新前沿 / 顶刊高影响召回
 * - explore: 同大类（有机半导体）下非订阅细分方向的跨方向探索召回
 */
export type RecallPath = "interest" | "bookmark_sim" | "trending" | "explore";

export interface InternalPaperEntity {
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
    tagId: string;
    confidence: number;
    tag: {
      id: string;
      slug: string;
      shortName: string;
      name: string;
      category: string;
      colorToken: string;
    };
  }>;
}

export interface RecalledCandidate {
  paper: InternalPaperEntity;
  recallPaths: Set<RecallPath>;
  /** 粗排阶段计算的快速先验分（0~1） */
  coarseScore: number;
  /** 向量化后的稀疏语义表征，供精排收藏相似度与混排 MMR 去重共用 */
  vector: Map<string, number>;
  /** 期刊/会议等级评价结果 */
  venueInfo: {
    tier: "S" | "A" | "B" | "C" | "PREPRINT";
    score: number; // [0, 1]
    label: string;
  };
}

export interface RankedCandidate extends RecalledCandidate {
  fineScore: number; // [0, 100]
  featureBreakdown: {
    recency: number;
    tagRelevance: number;
    venuePrestige: number;
    bookmarkSimilarity: number;
    exploreBonus: number;
  };
  dto: PaperCardDTO;
}

export interface RankingContext {
  nowMs: number;
  interestWeightByTagId: Map<string, { weight: number; shortName: string; category: string }>;
  userCategories: Set<string>;
  implicitTagAffinity: Map<string, number>;
  bookmarkCentroidVector: Map<string, number>;
  likedPaperIds: Set<string>;
  bookmarkedPaperIds: Set<string>;
  dismissedPaperIds: Set<string>;
  seenPaperIds: Set<string>;
  refreshSeed: string;
  isExplicitTagFiltered: boolean;
}
