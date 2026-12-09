import type { ILiteratureSourceProvider } from "@/core/interfaces";
import type { RawExternalPaper } from "@/types/domain";

interface SemanticScholarPaper {
  paperId: string;
  title?: string | null;
  abstract?: string | null;
  venue?: string | null;
  publicationDate?: string | null;
  year?: number | null;
  citationCount?: number | null;
  authors?: Array<{ name?: string }>;
  externalIds?: { DOI?: string; ArXiv?: string } | null;
  openAccessPdf?: { url?: string } | null;
  tldr?: { text?: string } | null;
}

/**
 * Semantic Scholar 学术图谱适配器（扩展预留）。
 *
 * 激活方式：在环境变量配置 SEMANTIC_SCHOLAR_API_KEY 后自动启用，
 * 提供带 TL;DR 与 OA PDF 链接的高引用跨学科文献。
 */
export class SemanticScholarLiteratureProvider implements ILiteratureSourceProvider {
  public readonly name = "semantic-scholar";

  public isEnabled(): boolean {
    return Boolean(process.env.SEMANTIC_SCHOLAR_API_KEY);
  }

  public async fetchLatestPapers(params: {
    query: string;
    limit: number;
  }): Promise<RawExternalPaper[]> {
    const apiKey = process.env.SEMANTIC_SCHOLAR_API_KEY;
    if (!apiKey) return [];

    const url = new URL("https://api.semanticscholar.org/graph/v1/paper/search");
    url.searchParams.set("query", params.query);
    url.searchParams.set("limit", String(params.limit));
    url.searchParams.set(
      "fields",
      "title,abstract,venue,publicationDate,year,citationCount,authors,externalIds,openAccessPdf,tldr"
    );

    const res = await fetch(url.toString(), {
      headers: {
        "x-api-key": apiKey,
        "User-Agent": "YueJianResearchApp/1.0",
      },
      signal: AbortSignal.timeout(12000),
    });

    if (!res.ok) {
      throw new Error(`Semantic Scholar API 请求失败: HTTP ${res.status}`);
    }

    const json = await res.json();
    const items: SemanticScholarPaper[] = json?.data || [];
    const results: RawExternalPaper[] = [];

    for (const item of items) {
      if (!item.title) continue;
      const doi = item.externalIds?.DOI?.trim() || null;
      const arxivId = item.externalIds?.ArXiv?.trim() || null;
      const abstract =
        item.abstract?.trim() ||
        item.tldr?.text?.trim() ||
        "Semantic Scholar indexed paper.";

      results.push({
        externalId: doi
          ? `doi:${doi.toLowerCase()}`
          : arxivId
            ? `arxiv:${arxivId}`
            : `s2:${item.paperId}`,
        doi,
        arxivId,
        source: "SEMANTIC_SCHOLAR",
        sourceType: arxivId && !item.venue ? "PREPRINT" : "JOURNAL",
        title: item.title.trim(),
        abstract,
        authors:
          (item.authors || [])
            .slice(0, 8)
            .map((a) => a.name || "")
            .filter(Boolean) || ["Author"],
        journal: item.venue?.trim() || (arxivId ? "arXiv" : "Academic Journal"),
        publishedAt: item.publicationDate
          ? new Date(item.publicationDate)
          : new Date(Date.UTC(item.year || new Date().getFullYear(), 0, 1)),
        url: doi
          ? `https://doi.org/${doi}`
          : `https://www.semanticscholar.org/paper/${item.paperId}`,
        pdfUrl: item.openAccessPdf?.url || null,
        citationCount: item.citationCount ?? 0,
      });
    }

    return results;
  }
}
