import type { ILiteratureSourceProvider } from "@/core/interfaces";
import { appConfig } from "@/lib/config";
import { stripXmlOrHtml } from "@/lib/json";
import type { RawExternalPaper } from "@/types/domain";

interface CrossrefAuthor {
  given?: string;
  family?: string;
  name?: string;
}

interface CrossrefWorkItem {
  DOI?: string;
  title?: string[];
  abstract?: string;
  author?: CrossrefAuthor[];
  "container-title"?: string[];
  published?: { "date-parts"?: number[][] };
  "published-online"?: { "date-parts"?: number[][] };
  "published-print"?: { "date-parts"?: number[][] };
  created?: { "date-parts"?: number[][] };
  URL?: string;
  link?: Array<{ URL?: string; "content-type"?: string }>;
  "is-referenced-by-count"?: number;
}

/**
 * Crossref 学术期刊文献适配器。
 *
 * 特点：
 * - 国内网络直连畅通（HTTP 200），覆盖 Nature / Science / Wiley (Adv. Mater.) / ACS / RSC 等主流期刊；
 * - 携带 mailto 进入 Polite Pool，获得更稳定高速的请求配额。
 */
export class CrossrefLiteratureProvider implements ILiteratureSourceProvider {
  public readonly name = "crossref";

  public isEnabled(): boolean {
    return true;
  }

  public async fetchLatestPapers(params: {
    query: string;
    limit: number;
  }): Promise<RawExternalPaper[]> {
    const url = new URL("https://api.crossref.org/works");
    url.searchParams.set("query", params.query);
    url.searchParams.set("rows", String(params.limit));
    url.searchParams.set("sort", "published");
    url.searchParams.set("order", "desc");
    url.searchParams.set(
      "filter",
      "type:journal-article,has-abstract:true,from-pub-date:2024-01-01"
    );
    url.searchParams.set("mailto", appConfig.contactEmail);

    const res = await fetch(url.toString(), {
      headers: {
        "User-Agent": `YueJianResearchApp/1.0 (mailto:${appConfig.contactEmail})`,
      },
      signal: AbortSignal.timeout(15000),
    });

    if (!res.ok) {
      throw new Error(`Crossref API 请求失败: HTTP ${res.status}`);
    }

    const json = await res.json();
    const items: CrossrefWorkItem[] = json?.message?.items || [];
    const results: RawExternalPaper[] = [];

    for (const item of items) {
      const doi = item.DOI?.trim();
      const rawTitle = item.title?.[0];
      if (!doi || !rawTitle) continue;

      const title = stripXmlOrHtml(rawTitle);
      const journal = item["container-title"]?.[0]
        ? stripXmlOrHtml(item["container-title"][0])
        : "Peer-Reviewed Journal";

      const abstract = item.abstract
        ? stripXmlOrHtml(item.abstract)
        : `Published in ${journal}. Click DOI link to view full article details on publisher site.`;

      const authors = (item.author || [])
        .slice(0, 8)
        .map((a) => a.name || [a.given, a.family].filter(Boolean).join(" ").trim())
        .filter(Boolean);

      const dateParts =
        item["published-online"]?.["date-parts"]?.[0] ||
        item["published-print"]?.["date-parts"]?.[0] ||
        item.published?.["date-parts"]?.[0] ||
        item.created?.["date-parts"]?.[0];

      const publishedAt = this.parseDateParts(dateParts);
      const pdfLink = item.link?.find((l) => l["content-type"]?.includes("pdf"))?.URL || null;

      results.push({
        externalId: `doi:${doi.toLowerCase()}`,
        doi,
        arxivId: null,
        source: "CROSSREF",
        sourceType: "JOURNAL",
        title,
        abstract,
        authors: authors.length > 0 ? authors : ["Journal Author"],
        journal,
        publishedAt,
        url: item.URL || `https://doi.org/${doi}`,
        pdfUrl: pdfLink,
        citationCount: item["is-referenced-by-count"] ?? 0,
      });
    }

    return results;
  }

  private parseDateParts(parts?: number[]): Date {
    const now = new Date();
    if (!parts || parts.length === 0) return now;
    const year = parts[0] || now.getFullYear();
    const month = (parts[1] || 1) - 1;
    const day = parts[2] || 1;
    const parsed = new Date(Date.UTC(year, month, day));
    // 防止期刊 ahead-of-print 未来排期日期长期霸占最新排序榜首
    return parsed.getTime() > now.getTime() ? now : parsed;
  }
}
