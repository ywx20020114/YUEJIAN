/**
 * 领域核心类型定义。
 * 所有后端服务、数据适配器和前端组件共享同一套契约，确保类型安全与可维护性。
 */

export type UserRole = "RESEARCHER" | "ADMIN";
export type PaperSource =
  | "CROSSREF"
  | "ARXIV"
  | "PUBMED"
  | "DOAJ"
  | "OPENALEX"
  | "SEMANTIC_SCHOLAR"
  | "CURATED";
export type PaperSourceType = "JOURNAL" | "PREPRINT";
export type InteractionType = "LIKE" | "BOOKMARK" | "DISMISS";
export type BehaviorEventType =
  | "DETAIL_OPEN"
  | "DETAIL_DWELL"
  | "OPEN_ORIGIN"
  | "OPEN_PDF"
  | "COPY_CITATION"
  | "LIKE"
  | "BOOKMARK"
  | "DISMISS"
  | "SEARCH"
  | "FEED_REFRESH"
  | "FILTER_CHANGE";
export type FeedSortMode = "recommended" | "latest" | "popular";
export type TimeRangeFilter = "7d" | "30d" | "90d" | "1y" | "all";

export interface TagKeywordRule {
  term: string;
  weight: number;
}

export interface InterestTagDTO {
  id: string;
  slug: string;
  name: string;
  shortName: string;
  category: string;
  description: string;
  colorToken: string;
  sortOrder: number;
}

export interface UserProfileDTO {
  id: string;
  email: string;
  displayName: string;
  affiliation: string;
  role: UserRole;
  onboardingCompleted: boolean;
  interests: Array<InterestTagDTO & { weight: number }>;
  stats: {
    likesCount: number;
    bookmarksCount: number;
  };
}

export interface PaperTagBadgeDTO {
  id: string;
  slug: string;
  shortName: string;
  name: string;
  colorToken: string;
  confidence: number;
}

export interface PaperCardDTO {
  id: string;
  externalId: string;
  doi: string | null;
  arxivId: string | null;
  source: PaperSource;
  sourceType: PaperSourceType;
  title: string;
  cardHeadline: string;
  oneLineSummary: string;
  highlights: string[];
  abstract: string;
  authors: string[];
  journal: string;
  publishedAt: string;
  url: string;
  pdfUrl: string | null;
  citationCount: number;
  likeCount: number;
  bookmarkCount: number;
  venueTier?: "S" | "A" | "B" | "C" | "PREPRINT";
  tags: PaperTagBadgeDTO[];
  /** 推荐引擎计算出的综合得分（0~100），仅在推荐流中展示参考 */
  recommendationScore?: number;
  /** 推荐理由标签，例如 "命中你的兴趣：OPV" */
  recommendationReason?: string;
  userState: {
    liked: boolean;
    bookmarked: boolean;
    dismissed: boolean;
  };
}

export interface PaperFeedQuery {
  userId?: string;
  tagSlugs?: string[];
  search?: string;
  sourceType?: PaperSourceType | "ALL";
  timeRange?: TimeRangeFilter;
  sort?: FeedSortMode;
  onlyBookmarked?: boolean;
  /** 本次会话已曝光的文献 ID 列表，用于在下拉刷新“换一批”时优先推荐未读文献 */
  seenIds?: string[];
  /** 刷新随机种子，在保持兴趣相关性的同时引入适度探索扰动 */
  refreshSeed?: string;
  page?: number;
  pageSize?: number;
}

export interface PaperFeedResult {
  items: PaperCardDTO[];
  total: number;
  page: number;
  pageSize: number;
  hasMore: boolean;
  /** 本次推荐下发批次 ID，用于关联后续点击、停留与收藏反馈 */
  requestId?: string;
}

/**
 * 外部学术数据源抓取返回的标准化文献结构。
 * 任何新接入的学术源（OpenAlex / Semantic Scholar / CNKI 等）只需映射为此结构。
 */
export interface RawExternalPaper {
  externalId: string;
  doi?: string | null;
  arxivId?: string | null;
  source: PaperSource;
  sourceType: PaperSourceType;
  title: string;
  abstract: string;
  authors: string[];
  journal: string;
  publishedAt: Date;
  url: string;
  pdfUrl?: string | null;
  citationCount?: number;
}
