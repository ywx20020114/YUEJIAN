import type { ILiteratureSourceProvider } from "@/core/interfaces";
import { appConfig } from "@/lib/config";
import { stripXmlOrHtml } from "@/lib/json";
import type { RawExternalPaper } from "@/types/domain";

/**
 * NCBI PubMed 开放文献适配器。
 *
 * 特点：
 * - 完全免费、无需 API Key、国内直连稳定（HTTP 200）；
 * - 覆盖生物电子 (OECT)、柔性可穿戴、有机光电材料、OLED/OPV 等交叉期刊（含 Nature / Adv. Mater. / ACS 系列）；
 * - 绝大多数记录自带完整英文摘要与 DOI。
 */
export class PubmedLiteratureProvider implements ILiteratureSourceProvider {
  public readonly name = "pubmed";

  public isEnabled(): boolean {
    return true;
  }

  public async fetchLatestPapers(params: {
    query: string;
    limit: number;
  }): Promise<RawExternalPaper[]> {
    const searchUrl = new URL(
      "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi"
    );
    searchUrl.searchParams.set("db", "pubmed");
    searchUrl.searchParams.set("term", params.query);
    searchUrl.searchParams.set("retmode", "json");
    searchUrl.searchParams.set("retmax", String(params.limit));
    searchUrl.searchParams.set("sort", "pub+date");
    searchUrl.searchParams.set("email", appConfig.contactEmail);

    const searchRes = await fetch(searchUrl.toString(), {
      headers: { "User-Agent": `YueJianResearchApp/1.0 (mailto:${appConfig.contactEmail})` },
      signal: AbortSignal.timeout(12000),
    });

    if (!searchRes.ok) {
      throw new Error(`PubMed ESearch 请求失败: HTTP ${searchRes.status}`);
    }

    const searchJson = await searchRes.json();
    const idList: string[] = searchJson?.esearchresult?.idlist || [];
    if (idList.length === 0) return [];

    const fetchUrl = new URL(
      "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi"
    );
    fetchUrl.searchParams.set("db", "pubmed");
    fetchUrl.searchParams.set("id", idList.join(","));
    fetchUrl.searchParams.set("retmode", "xml");
    fetchUrl.searchParams.set("email", appConfig.contactEmail);

    const fetchRes = await fetch(fetchUrl.toString(), {
      headers: { "User-Agent": `YueJianResearchApp/1.0 (mailto:${appConfig.contactEmail})` },
      signal: AbortSignal.timeout(15000),
    });

    if (!fetchRes.ok) {
      throw new Error(`PubMed EFetch 请求失败: HTTP ${fetchRes.status}`);
    }

    const xml = await fetchRes.text();
    return this.parsePubmedXml(xml);
  }

  /**
   * 轻量无依赖解析 PubMed EFetch XML 中的 <PubmedArticle> 条目。
   */
  public parsePubmedXml(xml: string): RawExternalPaper[] {
    const articles = xml.match(/<PubmedArticle>[\s\S]*?<\/PubmedArticle>/g) || [];
    const results: RawExternalPaper[] = [];

    for (const article of articles) {
      const pmid = this.extractTag(article, "PMID");
      const titleRaw = this.extractTag(article, "ArticleTitle");
      if (!pmid || !titleRaw) continue;

      const title = stripXmlOrHtml(titleRaw);

      const abstractParts = [
        ...article.matchAll(/<AbstractText[^>]*>([\s\S]*?)<\/AbstractText>/g),
      ]
        .map((m) => stripXmlOrHtml(m[1]))
        .filter(Boolean);

      const journal =
        stripXmlOrHtml(this.extractTag(article, "ISOAbbreviation")) ||
        stripXmlOrHtml(this.extractTag(article, "Title")) ||
        "PubMed Indexed Journal";

      const abstract =
        abstractParts.join(" ").trim() ||
        `Indexed in PubMed (${journal}). Click link to view full article details.`;

      const authorMatches = [
        ...article.matchAll(
          /<Author[^>]*>[\s\S]*?<LastName>([\s\S]*?)<\/LastName>[\s\S]*?(?:<ForeName>([\s\S]*?)<\/ForeName>)?[\s\S]*?<\/Author>/g
        ),
      ];
      const authors = authorMatches
        .slice(0, 8)
        .map((m) => [stripXmlOrHtml(m[2] || ""), stripXmlOrHtml(m[1] || "")].filter(Boolean).join(" "))
        .filter(Boolean);

      const doiMatch = article.match(/<ArticleId IdType="doi">([\s\S]*?)<\/ArticleId>/i);
      const doi = doiMatch ? doiMatch[1].trim() : null;

      const pmcMatch = article.match(/<ArticleId IdType="pmc">([\s\S]*?)<\/ArticleId>/i);
      const pmcId = pmcMatch ? pmcMatch[1].trim() : null;

      const pubYear = Number(
        this.extractTag(article, "Year") || new Date().getFullYear()
      );
      const pubMonthRaw = this.extractTag(article, "Month");
      const pubMonth = this.parseMonth(pubMonthRaw);
      const pubDay = Number(this.extractTag(article, "Day") || "1");

      results.push({
        externalId: doi ? `doi:${doi.toLowerCase()}` : `pubmed:${pmid}`,
        doi,
        arxivId: null,
        source: "PUBMED",
        sourceType: "JOURNAL",
        title,
        abstract,
        authors: authors.length > 0 ? authors : ["PubMed Author"],
        journal,
        publishedAt: new Date(Date.UTC(pubYear, pubMonth, Math.max(1, pubDay))),
        url: doi ? `https://doi.org/${doi}` : `https://pubmed.ncbi.nlm.nih.gov/${pmid}/`,
        pdfUrl: pmcId
          ? `https://pmc.ncbi.nlm.nih.gov/articles/${pmcId}/pdf/`
          : null,
        citationCount: 0,
      });
    }

    return results;
  }

  private extractTag(block: string, tag: string): string {
    const match = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, "i"));
    return match ? match[1].trim() : "";
  }

  private parseMonth(raw: string): number {
    if (!raw) return 0;
    const num = Number(raw);
    if (Number.isFinite(num) && num >= 1 && num <= 12) return num - 1;
    const months = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
    const idx = months.indexOf(raw.slice(0, 3).toLowerCase());
    return idx >= 0 ? idx : 0;
  }
}
