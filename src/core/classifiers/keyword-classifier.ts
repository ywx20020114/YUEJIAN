import type { ClassificationMatch, ITagClassifier } from "@/core/interfaces";
import type { TagKeywordRule } from "@/types/domain";

/**
 * 基于加权领域词典的自动标签分类器。
 *
 * 规则：
 * - 标题命中权重乘以 2.0，摘要命中权重乘以 1.0；
 * - 对同一词条去重计分，避免长摘要重复词虚高；
 * - 归一化后保留得分 >= 0.25 的前 3 个最相关标签；若均未命中但属有机半导体，
 *   由调用方或兜底逻辑关联最接近标签。
 */
export class KeywordTagClassifier implements ITagClassifier {
  public classify(
    title: string,
    abstract: string,
    tagRules: Array<{ slug: string; rules: TagKeywordRule[] }>
  ): ClassificationMatch[] {
    const titleLower = title.toLowerCase();
    const abstractLower = abstract.toLowerCase();

    const matches: ClassificationMatch[] = [];

    for (const tag of tagRules) {
      let score = 0;
      let maxPossible = 0;
      const matchedTerms: string[] = [];

      for (const rule of tag.rules) {
        const term = rule.term.toLowerCase();
        maxPossible += rule.weight;

        const inTitle = titleLower.includes(term);
        const inAbstract = abstractLower.includes(term);

        if (inTitle || inAbstract) {
          matchedTerms.push(rule.term);
          score += inTitle ? rule.weight * 2.0 : rule.weight;
        }
      }

      if (matchedTerms.length === 0 || maxPossible === 0) {
        continue;
      }

      // 将原始匹配分压缩映射至 [0.3, 0.99] 置信度区间
      const rawRatio = score / Math.max(maxPossible * 0.45, 4.0);
      const confidence = Number(Math.min(0.99, Math.max(0.32, rawRatio)).toFixed(2));

      matches.push({
        tagSlug: tag.slug,
        confidence,
        matchedTerms,
      });
    }

    return matches.sort((a, b) => b.confidence - a.confidence).slice(0, 3);
  }
}
