import type {
  ILiteratureSourceProvider,
  IPaperSummarizer,
  ITagClassifier,
} from "@/core/interfaces";
import { KeywordTagClassifier } from "@/core/classifiers/keyword-classifier";
import { ArxivLiteratureProvider } from "@/core/providers/arxiv-provider";
import { CrossrefLiteratureProvider } from "@/core/providers/crossref-provider";
import { DoajLiteratureProvider } from "@/core/providers/doaj-provider";
import { OpenAlexLiteratureProvider } from "@/core/providers/openalex-provider";
import { PubmedLiteratureProvider } from "@/core/providers/pubmed-provider";
import { SemanticScholarLiteratureProvider } from "@/core/providers/semantic-scholar-provider";
import { AdaptivePaperSummarizer } from "@/core/summarizers/card-summarizer";
import { ORGANIC_SEMICONDUCTOR_TAXONOMY } from "@/core/taxonomy/organic-semiconductors";
import { TitleTranslatorService } from "@/core/translators/title-translator";
import { safeJsonParseArray } from "@/lib/json";
import { prisma } from "@/lib/prisma";
import type { RawExternalPaper, TagKeywordRule } from "@/types/domain";

export interface SyncExecutionSummary {
  fetchedTotal: number;
  upsertedTotal: number;
  providerResults: Array<{
    provider: string;
    fetched: number;
    upserted: number;
    status: "SUCCESS" | "PARTIAL" | "FAILED";
    error?: string;
  }>;
}

/**
 * 文献抓取、去重、标签分类与卡片速读生成服务。
 *
 * 采用依赖注入（Providers / Classifier / Summarizer），支持：
 * - 多源异构学术数据去重合并（DOI / arXiv ID / externalId 三重防重）；
 * - 数据库领域词典动态加载，新增领域标签无需重启服务即可参与自动分类；
 * - 完整记录 SyncLog，便于监控各数据源健康状态。
 */
export class IngestionService {
  private readonly providers: ILiteratureSourceProvider[];
  private readonly classifier: ITagClassifier;
  private readonly summarizer: IPaperSummarizer;

  constructor(deps?: {
    providers?: ILiteratureSourceProvider[];
    classifier?: ITagClassifier;
    summarizer?: IPaperSummarizer;
  }) {
    this.providers = deps?.providers ?? [
      new ArxivLiteratureProvider(),
      new CrossrefLiteratureProvider(),
      new PubmedLiteratureProvider(),
      new DoajLiteratureProvider(),
      new OpenAlexLiteratureProvider(),
      new SemanticScholarLiteratureProvider(),
    ];
    this.classifier = deps?.classifier ?? new KeywordTagClassifier();
    this.summarizer = deps?.summarizer ?? new AdaptivePaperSummarizer();
  }

  /**
   * 同步标签体系定义到数据库（幂等操作）。
   */
  public async ensureTaxonomySeeded(): Promise<void> {
    for (const item of ORGANIC_SEMICONDUCTOR_TAXONOMY) {
      await prisma.interestTag.upsert({
        where: { slug: item.slug },
        update: {
          name: item.name,
          shortName: item.shortName,
          category: item.category,
          description: item.description,
          colorToken: item.colorToken,
          sortOrder: item.sortOrder,
          keywordsJson: JSON.stringify(item.rules),
        },
        create: {
          slug: item.slug,
          name: item.name,
          shortName: item.shortName,
          category: item.category,
          description: item.description,
          colorToken: item.colorToken,
          sortOrder: item.sortOrder,
          keywordsJson: JSON.stringify(item.rules),
        },
      });
    }
  }

  /**
   * 从所有已启用的数据源同步最新有机半导体文献。
   */
  public async syncLatestOrganicSemiconductorPapers(options?: {
    perTagLimit?: number;
    tagSlugs?: string[];
  }): Promise<SyncExecutionSummary> {
    await this.ensureTaxonomySeeded();

    const perTagLimit = options?.perTagLimit ?? 3;
    const dbTags = await prisma.interestTag.findMany({
      orderBy: { sortOrder: "asc" },
    });

    const tagIdBySlug = new Map(dbTags.map((t) => [t.slug, t.id]));
    const classifierRules = dbTags.map((t) => ({
      slug: t.slug,
      rules: safeJsonParseArray<TagKeywordRule>(t.keywordsJson),
    }));

    const targetTaxonomy = options?.tagSlugs?.length
      ? ORGANIC_SEMICONDUCTOR_TAXONOMY.filter((t) => options.tagSlugs!.includes(t.slug))
      : ORGANIC_SEMICONDUCTOR_TAXONOMY;

    const providerResults: SyncExecutionSummary["providerResults"] = [];
    let fetchedTotal = 0;
    let upsertedTotal = 0;

    for (const provider of this.providers) {
      if (!provider.isEnabled()) continue;

      const startedAt = Date.now();
      let providerFetched = 0;
      let providerUpserted = 0;
      const errors: string[] = [];

      // 为控制免费源请求频率与耗时，挑选具有代表性的子领域检索词合并/轮询
      for (const tax of targetTaxonomy) {
        const query =
          provider.name === "arxiv"
            ? tax.ingestionQueries.arxiv
            : provider.name === "crossref"
              ? tax.ingestionQueries.crossref
              : tax.ingestionQueries.keyword;

        try {
          const papers = await provider.fetchLatestPapers({
            query,
            limit: perTagLimit,
          });
          providerFetched += papers.length;

          for (const rawPaper of papers) {
            const didUpsert = await this.upsertClassifiedPaper(
              rawPaper,
              tax.slug,
              classifierRules,
              tagIdBySlug
            );
            if (didUpsert) providerUpserted += 1;
          }
          // 礼貌间隔 350ms，避免高频请求触发公共学术 API 限流 (HTTP 429)
          await new Promise((resolve) => setTimeout(resolve, 350));
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          errors.push(`[${tax.slug}] ${msg}`);
        }
      }

      const status: "SUCCESS" | "PARTIAL" | "FAILED" =
        errors.length === 0
          ? "SUCCESS"
          : providerUpserted > 0 || providerFetched > 0
            ? "PARTIAL"
            : "FAILED";

      await prisma.syncLog.create({
        data: {
          provider: provider.name,
          query: `organic-semiconductors (${targetTaxonomy.length} tags)`,
          fetchedCount: providerFetched,
          upsertedCount: providerUpserted,
          status,
          errorMessage: errors.length > 0 ? errors.slice(0, 3).join(" | ") : null,
          durationMs: Date.now() - startedAt,
        },
      });

      fetchedTotal += providerFetched;
      upsertedTotal += providerUpserted;
      providerResults.push({
        provider: provider.name,
        fetched: providerFetched,
        upserted: providerUpserted,
        status,
        error: errors[0],
      });
    }

    return {
      fetchedTotal,
      upsertedTotal,
      providerResults,
    };
  }

  /**
   * 对单篇外部文献执行去重、自动打标、生成卡片速读并落库。
   */
  public async upsertClassifiedPaper(
    rawPaper: RawExternalPaper,
    fallbackTagSlug: string,
    classifierRules: Array<{ slug: string; rules: TagKeywordRule[] }>,
    tagIdBySlug: Map<string, string>
  ): Promise<boolean> {
    const matches = this.classifier.classify(
      rawPaper.title,
      rawPaper.abstract,
      classifierRules
    );

    const finalTags =
      matches.length > 0
        ? matches
        : [{ tagSlug: fallbackTagSlug, confidence: 0.55, matchedTerms: [] }];

    const summary = await this.summarizer.summarize(
      rawPaper,
      finalTags.map((m) => m.tagSlug)
    );

    // 若已存在同 DOI 的期刊文献，避免预印本重复写入或覆盖已有高质量人工精编文案
    const existingByDoi = rawPaper.doi
      ? await prisma.paper.findFirst({ where: { doi: rawPaper.doi } })
      : null;

    const existing =
      existingByDoi ??
      (await prisma.paper.findUnique({ where: { externalId: rawPaper.externalId } }));

    if (existing && existing.source === "CURATED") {
      // 保留精编示例数据的中文精选卡片文案，仅补充引用量等元信息
      await prisma.paper.update({
        where: { id: existing.id },
        data: {
          citationCount: Math.max(existing.citationCount, rawPaper.citationCount ?? 0),
        },
      });
      return false;
    }

    const shouldUpgradeSummary =
      Boolean(existing) &&
      existing!.source !== "CURATED" &&
      rawPaper.abstract.length > existing!.abstract.length + 40;

    const paperRecord = await prisma.paper.upsert({
      where: {
        externalId: existing?.externalId ?? rawPaper.externalId,
      },
      update: {
        title: rawPaper.title,
        abstract: shouldUpgradeSummary ? rawPaper.abstract : existing?.abstract ?? rawPaper.abstract,
        cardHeadline: shouldUpgradeSummary ? summary.cardHeadline : undefined,
        oneLineSummary: shouldUpgradeSummary ? summary.oneLineSummary : undefined,
        highlightsJson: shouldUpgradeSummary
          ? JSON.stringify(summary.highlights)
          : undefined,
        journal: rawPaper.journal,
        publishedAt: rawPaper.publishedAt,
        url: rawPaper.url,
        pdfUrl: rawPaper.pdfUrl ?? undefined,
        citationCount: Math.max(
          existing?.citationCount ?? 0,
          rawPaper.citationCount ?? 0
        ),
      },
      create: {
        externalId: rawPaper.externalId,
        doi: rawPaper.doi ?? null,
        arxivId: rawPaper.arxivId ?? null,
        source: rawPaper.source,
        sourceType: rawPaper.sourceType,
        title: rawPaper.title,
        cardHeadline: summary.cardHeadline,
        oneLineSummary: summary.oneLineSummary,
        highlightsJson: JSON.stringify(summary.highlights),
        abstract: rawPaper.abstract,
        authorsJson: JSON.stringify(rawPaper.authors),
        journal: rawPaper.journal,
        publishedAt: rawPaper.publishedAt,
        url: rawPaper.url,
        pdfUrl: rawPaper.pdfUrl ?? null,
        citationCount: rawPaper.citationCount ?? 0,
      },
    });

    for (const match of finalTags) {
      const tagId = tagIdBySlug.get(match.tagSlug);
      if (!tagId) continue;

      await prisma.paperTag.upsert({
        where: {
          paperId_tagId: {
            paperId: paperRecord.id,
            tagId,
          },
        },
        update: {
          confidence: match.confidence,
        },
        create: {
          paperId: paperRecord.id,
          tagId,
          confidence: match.confidence,
        },
      });
    }

    return true;
  }

  /**
   * 存量文献中文标题回填：将尚未翻译为中文、或仍带旧版【标签】前缀/省略号的标题批量中文化。
   */
  public async backfillChineseTitles(limit = 120): Promise<{
    scanned: number;
    updated: number;
  }> {
    const candidates = await prisma.paper.findMany({
      orderBy: { publishedAt: "desc" },
      take: limit,
      select: {
        id: true,
        title: true,
        cardHeadline: true,
      },
    });

    let updated = 0;
    for (const p of candidates) {
      const hasLegacyPrefix = p.cardHeadline.startsWith("【");
      const missingChinese = !TitleTranslatorService.hasChinese(p.cardHeadline);
      const isTruncated = p.cardHeadline.endsWith("...");

      if (!hasLegacyPrefix && !missingChinese && !isTruncated) {
        continue;
      }

      const translated = await TitleTranslatorService.translateTitleToChinese(p.title);
      if (translated && TitleTranslatorService.hasChinese(translated)) {
        await prisma.paper.update({
          where: { id: p.id },
          data: { cardHeadline: translated },
        });
        updated += 1;
        await new Promise((resolve) => setTimeout(resolve, 120));
      }
    }

    return { scanned: candidates.length, updated };
  }
}
