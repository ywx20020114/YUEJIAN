/**
 * 企业级核心抽象接口（面向扩展的端口/适配器架构）。
 *
 * 后期扩展指南：
 * - 新增学术源（如 Semantic Scholar、CNKI、PubMed）：实现 ILiteratureSourceProvider 并注册到 IngestionService。
 * - 接入大模型自动翻译/结构化总结：实现 IPaperSummarizer 并替换默认启发式总结器。
 * - 升级向量召回或协同过滤：实现 IRecommendationEngine 并替换默认加权排序引擎。
 */

import type {
  PaperCardDTO,
  PaperFeedQuery,
  PaperFeedResult,
  RawExternalPaper,
  TagKeywordRule,
} from "@/types/domain";

export interface ClassificationMatch {
  tagSlug: string;
  confidence: number;
  matchedTerms: string[];
}

export interface PaperSummaryOutput {
  cardHeadline: string;
  oneLineSummary: string;
  highlights: string[];
}

export interface ILiteratureSourceProvider {
  /** 数据源唯一标识（如 'crossref' | 'arxiv' | 'openalex'） */
  readonly name: string;

  /** 是否在当前配置下可用 */
  isEnabled(): boolean;

  /** 根据检索词拉取最新文献 */
  fetchLatestPapers(params: {
    query: string;
    limit: number;
  }): Promise<RawExternalPaper[]>;
}

export interface ITagClassifier {
  /** 根据标题与摘要自动匹配相关领域兴趣标签 */
  classify(
    title: string,
    abstract: string,
    tagRules: Array<{ slug: string; rules: TagKeywordRule[] }>
  ): ClassificationMatch[];
}

export interface IPaperSummarizer {
  /** 将原始英文标题与摘要加工为小红书卡片易读的结构化速读内容 */
  summarize(paper: RawExternalPaper, matchedTags: string[]): Promise<PaperSummaryOutput>;
}

export interface IRecommendationEngine {
  /** 为指定用户与筛选条件生成排序后的文献信息流 */
  getFeed(query: PaperFeedQuery): Promise<PaperFeedResult>;

  /** 获取与当前文献相似的延伸推荐 */
  getRelatedPapers(paperId: string, userId?: string, limit?: number): Promise<PaperCardDTO[]>;
}
