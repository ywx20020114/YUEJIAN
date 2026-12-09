import type { ILiteratureSourceProvider } from "@/core/interfaces";
import { stripXmlOrHtml } from "@/lib/json";
import type { RawExternalPaper } from "@/types/domain";

interface DoajArticle {
  id: string;
  bibjson?: {
    title?: string;
    abstract?: string;
    year?: string;
    month?: string;
    author?: Array<{ name?: string }>;
    journal?: { title?: string };
    identifier?: Array<{ type?: string; id?: string }>;
    link?: Array<{ type?: string; url?: string; content_type?: string }>;
  };
}

/**
 * DOAJ (Directory of Open Access Journals) 开放获取期刊文献适配器。
 *
 * 特点：
 * - 100% 免费、无需 API Key、国内直连稳定；
 * - 全量开放获取（Open Access），提供完整英文摘要与全文直链；
 * - 补充材料科学、纳米光电子与化学工程 OA 期刊最新论文。
 */
export class DoajLiteratureProvider implements ILiteratureSourceProvider {
  public readonly name = "doaj";

  public isEnabled(): boolean {
    return true;
  }

  public async fetchLatestPapers(params: {
    query: string;
    limit: number;
  }): Promise<RawExternalPaper[]> {
    const encodedQuery = encodeURIComponent(params.query);
    const url = new URL(`https://doaj.org/api/search/articles/${encodedQuery}`);
    url.searchParams.set("pageSize", String(params.limit));
    url.searchParams.set("sort", "created_date:desc");

    const res = await fetch(url.toString(), {
      headers: { "User-Agent": "YueJianResearchApp/1.0" },
      signal: AbortSignal.timeout(12000),
    });

    if (!res.ok) {
      throw new Error(`DOAJ API 请求失败: HTTP ${res.status}`);
    }

    const json = await res.json();
    const items: DoajArticle[] = json?.results || [];
    const results: RawExternalPaper[] = [];

    for (const item of items) {
      const bib = item.bibjson;
      if (!bib?.title || !bib?.abstract) continue;

      const doiObj = bib.identifier?.find((id) => id.type?.toLowerCase() === "doi");
      const doi = doiObj?.id?.trim() || null;

      const fulltextLink = bib.link?.find((l) => l.type === "fulltext")?.url;
      const pdfLink =
        bib.link?.find((l) => l.content_type?.toLowerCase().includes("pdf"))?.url || null;

      const year = Number(bib.year || new Date().getFullYear());
      const month = Math.max(0, Math.min(11, Number(bib.month || "1") - 1));
      const authors = (bib.author || [])
        .slice(0, 8)
        .map((a) => a.name?.trim() || "")
        .filter(Boolean);

      results.push({
        externalId: doi ? `doi:${doi.toLowerCase()}` : `doaj:${item.id}`,
        doi,
        arxivId: null,
        source: "DOAJ",
        sourceType: "JOURNAL",
        title: stripXmlOrHtml(bib.title),
        abstract: stripXmlOrHtml(bib.abstract),
        authors: authors.length > 0 ? authors : ["OA Author"],
        journal: bib.journal?.title?.trim() || "DOAJ Open Access",
        publishedAt: new Date(Date.UTC(year, month, 1)),
        url: fulltextLink || (doi ? `https://doi.org/${doi}` : `https://doaj.org/article/${item.id}`),
        pdfUrl: pdfLink,
        citationCount: 0,
      });
    }

    return results;
  }
}
