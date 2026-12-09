/**
 * 轻量级现代稀疏语义向量器（TF-IDF + BM25 词频饱和 + 余弦相似度）。
 *
 * 用途：
 * 1. 基于用户收藏/点赞文献动态构建「用户收藏兴趣质心向量（User Bookmark Centroid）」；
 * 2. 在精排阶段计算候选文献与用户收藏质心的余弦相似度；
 * 3. 在混排阶段作为 MMR (Maximal Marginal Relevance) 文献去冗余的相似度依据。
 *
 * 扩展性：当后续接入在线稠密向量（如 BGE / OpenAI Embedding）存入 pgvector 时，
 * 只需替换 `computeVector` 与 `cosineSimilarity` 即可无缝升级。
 */

const STOP_WORDS = new Set([
  "the", "and", "for", "with", "that", "this", "from", "are", "was", "were",
  "been", "have", "has", "had", "into", "via", "using", "based", "study",
  "studies", "work", "paper", "report", "reported", "demonstrate", "show",
  "shown", "results", "achieve", "achieved", "high", "novel", "new", "method",
  "approach", "properties", "performance", "effect", "effects", "their", "these",
  "which", "between", "under", "through", "such", "also", "can", "more", "than",
  "here", "both", "however", "investigated", "investigate", "enhanced", "improved",
]);

export class SparseSemanticVectorizer {
  /**
   * 对学术文本执行领域友好的分词：保留连字符与材料体系词（如 n-type, mr-tadf, pedot:pss）。
   */
  public static tokenize(text: string): string[] {
    const normalized = text
      .toLowerCase()
      .replace(/[^a-z0-9\u4e00-\u9fa5:+-]+/g, " ")
      .trim();

    if (!normalized) return [];
    const rawTokens = normalized.split(/\s+/);
    const result: string[] = [];

    for (const tok of rawTokens) {
      const cleaned = tok.replace(/^[:+-]+|[:+-]+$/g, "");
      if (cleaned.length < 2) continue;
      if (STOP_WORDS.has(cleaned)) continue;
      result.push(cleaned);
    }
    return result;
  }

  /**
   * 批量构建语料库 IDF 词典并对每篇文献生成 L2 归一化稀疏向量。
   * 标题词权重为摘要的 2.5 倍，标签词权重为 2.0 倍。
   */
  public static buildCorpusVectors<
    T extends { id: string; title: string; abstract: string; tagSlugs: string[] }
  >(docs: T[]): Map<string, Map<string, number>> {
    const docFreq = new Map<string, number>();
    const rawTfByDoc = new Map<string, Map<string, number>>();

    for (const doc of docs) {
      const tf = new Map<string, number>();
      const titleTokens = SparseSemanticVectorizer.tokenize(doc.title);
      const abstractTokens = SparseSemanticVectorizer.tokenize(doc.abstract);

      for (const t of titleTokens) {
        tf.set(t, (tf.get(t) ?? 0) + 2.5);
      }
      for (const t of abstractTokens) {
        tf.set(t, (tf.get(t) ?? 0) + 1.0);
      }
      for (const slug of doc.tagSlugs) {
        const tagKey = `tag:${slug}`;
        tf.set(tagKey, (tf.get(tagKey) ?? 0) + 2.0);
      }

      rawTfByDoc.set(doc.id, tf);
      for (const term of tf.keys()) {
        docFreq.set(term, (docFreq.get(term) ?? 0) + 1);
      }
    }

    const totalDocs = Math.max(1, docs.length);
    const vectors = new Map<string, Map<string, number>>();

    for (const [docId, tf] of rawTfByDoc.entries()) {
      const weighted = new Map<string, number>();
      let normSq = 0;

      for (const [term, count] of tf.entries()) {
        const df = docFreq.get(term) ?? 1;
        // 平滑 IDF + BM25 次线性词频饱和 (1 + ln(tf))
        const idf = Math.log(1 + (totalDocs - df + 0.5) / (df + 0.5));
        const score = (1 + Math.log(count)) * Math.max(0.25, idf);
        weighted.set(term, score);
        normSq += score * score;
      }

      const norm = Math.sqrt(normSq) || 1;
      for (const [term, val] of weighted.entries()) {
        weighted.set(term, val / norm);
      }
      vectors.set(docId, weighted);
    }

    return vectors;
  }

  /**
   * 根据多篇收藏/点赞文献向量聚合用户收藏质心向量（L2 归一化）。
   */
  public static buildWeightedCentroid(
    items: Array<{ vector: Map<string, number>; weight: number }>
  ): Map<string, number> {
    const centroid = new Map<string, number>();
    if (items.length === 0) return centroid;

    for (const { vector, weight } of items) {
      for (const [term, val] of vector.entries()) {
        centroid.set(term, (centroid.get(term) ?? 0) + val * weight);
      }
    }

    let normSq = 0;
    for (const val of centroid.values()) {
      normSq += val * val;
    }
    const norm = Math.sqrt(normSq);
    if (norm === 0) return centroid;

    for (const [term, val] of centroid.entries()) {
      centroid.set(term, val / norm);
    }
    return centroid;
  }

  /**
   * 计算两个已 L2 归一化稀疏向量的余弦相似度（范围 [0, 1]）。
   */
  public static cosineSimilarity(
    vecA: Map<string, number>,
    vecB: Map<string, number>
  ): number {
    if (vecA.size === 0 || vecB.size === 0) return 0;
    const [smaller, larger] = vecA.size <= vecB.size ? [vecA, vecB] : [vecB, vecA];

    let dot = 0;
    for (const [term, val] of smaller.entries()) {
      const other = larger.get(term);
      if (other !== undefined) {
        dot += val * other;
      }
    }
    return Math.max(0, Math.min(1, dot));
  }
}
