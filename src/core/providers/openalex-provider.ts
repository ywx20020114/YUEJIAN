import type { ILiteratureSourceProvider } from "@/core/interfaces";
import { appConfig } from "@/lib/config";
import type { RawExternalPaper } from "@/types/domain";

interface OpenAlexWork {
  id: string;
  doi?: string | null;
  title?: string | null;
  publication_date?: string | null;
  cited_by_count?: number;
  abstract_inverted_index?: Record<string, number[]> | null;
  authorships?: Array<{ author?: { display_name?: string } }>;
  primary_location?: {
    landing_page_url?: string | null;
    pdf_url?: string | null;
    source?: { display_name?: string | null } | null;
  } | null;
}

/**
 * OpenAlex 全球开放学术知识图谱适配器（扩展预留）。
 *
 * 激活方式：在环境变量中配置免费的 OPENALEX_API_KEY 即可自动启用，
 * 并与 Crossref / arXiv 数据源通过 DOI 自动去重融合。
 */
export class OpenAlexLiteratureProvider implements ILiteratureSourceProvider {
  public readonly name = "openalex";

  public isEnabled(): boolean {
    return Boolean(appConfig.openAlexApiKey);
  }

  public async fetchLatestPapers(params: {
    query: string;
    limit: number;
  }): Promise<RawExternalPaper[]> {
    if (!this.isEnabled()) return [];

    const url = new URL("https://api.openalex.org/works");
    url.searchParams.set("search", params.query);
    url.searchParams.set("per-page", String(params.limit));
    url.searchParams.set("sort", "publication_date:desc");
    url.searchParams.set("api_key", appConfig.openAlexApiKey);
    url.searchParams.set("mailto", appConfig.contactEmail);

    const res = await fetch(url.toString(), {
      headers: {
        "User-Agent": `YueJianResearchApp/1.0 (mailto:${appConfig.contactEmail})`,
      },
      signal: AbortSignal.timeout(15000),
    });

    if (!res.ok) {
      throw new Error(`OpenAlex API 请求失败: HTTP ${res.status}`);
    }

    const json = await res.json();
    const items: OpenAlexWork[] = json?.results || [];
    const results: RawExternalPaper[] = [];

    for (const work of items) {
      if (!work.title) continue;
      const doiClean = work.doi ? work.doi.replace(/^https?:\/\/doi\.org\//i, "") : null;
      const abstract =
        this.reconstructAbstract(work.abstract_inverted_index) ||
        "OpenAlex indexed paper. Visit landing page for full abstract.";

      const authors = (work.authorships || [])
        .slice(0, 8)
        .map((a) => a.author?.display_name || "")
        .filter(Boolean);

      const journal = work.primary_location?.source?.display_name || "Academic Journal";

      results.push({
        externalId: doiClean ? `doi:${doiClean.toLowerCase()}` : `openalex:${work.id}`,
        doi: doiClean,
        arxivId: null,
        source: "OPENALEX",
        sourceType: "JOURNAL",
        title: work.title,
        abstract,
        authors: authors.length > 0 ? authors : ["Author"],
        journal,
        publishedAt: work.publication_date ? new Date(work.publication_date) : new Date(),
        url:
          work.primary_location?.landing_page_url ||
          (doiClean ? `https://doi.org/${doiClean}` : work.id),
        pdfUrl: work.primary_location?.pdf_url || null,
        citationCount: work.cited_by_count ?? 0,
      });
    }

    return results;
  }

  private reconstructAbstract(index?: Record<string, number[]> | null): string {
    if (!index) return "";
    const words: string[] = [];
    for (const [word, positions] of Object.entries(index)) {
      for (const pos of positions) {
        words[pos] = word;
      }
    }
    return words.filter(Boolean).join(" ").trim();
  }
}
