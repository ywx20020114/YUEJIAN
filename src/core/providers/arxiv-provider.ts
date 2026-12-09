import type { ILiteratureSourceProvider } from "@/core/interfaces";
import type { RawExternalPaper } from "@/types/domain";

/**
 * arXiv 开放预印本数据源适配器。
 *
 * 特点：
 * - 国内直连稳定、完全免费、无需 API Key；
 * - 覆盖材料物理 (cond-mat.mtrl-sci)、应用物理 (physics.app-ph) 等最新预印本；
 * - 提供完整摘要与免费 PDF 全文直链。
 */
export class ArxivLiteratureProvider implements ILiteratureSourceProvider {
  public readonly name = "arxiv";

  public isEnabled(): boolean {
    return true;
  }

  public async fetchLatestPapers(params: {
    query: string;
    limit: number;
  }): Promise<RawExternalPaper[]> {
    const url = new URL("https://export.arxiv.org/api/query");
    url.searchParams.set("search_query", params.query);
    url.searchParams.set("start", "0");
    url.searchParams.set("max_results", String(params.limit));
    url.searchParams.set("sortBy", "submittedDate");
    url.searchParams.set("sortOrder", "descending");

    const res = await fetch(url.toString(), {
      headers: {
        "User-Agent": "YueJianResearchApp/1.0",
      },
      signal: AbortSignal.timeout(15000),
    });

    if (!res.ok) {
      throw new Error(`arXiv API 请求失败: HTTP ${res.status}`);
    }

    const xml = await res.text();
    return this.parseAtomFeed(xml);
  }

  /**
   * 轻量无依赖 Atom XML 解析器，提取 arXiv <entry> 核心元数据。
   */
  public parseAtomFeed(xml: string): RawExternalPaper[] {
    const entries = xml.match(/<entry>[\s\S]*?<\/entry>/g) || [];
    const results: RawExternalPaper[] = [];

    for (const entry of entries) {
      const idUrl = this.extractTag(entry, "id");
      const title = this.cleanText(this.extractTag(entry, "title"));
      const abstract = this.cleanText(this.extractTag(entry, "summary"));
      const publishedRaw = this.extractTag(entry, "published");

      if (!idUrl || !title || !abstract) continue;

      const arxivIdMatch = idUrl.match(/arxiv\.org\/abs\/([^v<\s]+)(v\d+)?/i);
      const arxivId = arxivIdMatch ? arxivIdMatch[1] : idUrl.split("/").pop() || idUrl;

      const authorMatches = [...entry.matchAll(/<author>\s*<name>([\s\S]*?)<\/name>/g)];
      const authors = authorMatches.map((m) => this.cleanText(m[1])).filter(Boolean);

      const categoryMatch = entry.match(/<arxiv:primary_category[^>]*term="([^"]+)"/);
      const primaryCategory = categoryMatch ? categoryMatch[1] : "cond-mat.mtrl-sci";

      const doiMatch = entry.match(/<arxiv:doi[^>]*>([\s\S]*?)<\/arxiv:doi>/);
      const doi = doiMatch ? this.cleanText(doiMatch[1]) : null;

      results.push({
        externalId: `arxiv:${arxivId}`,
        arxivId,
        doi,
        source: "ARXIV",
        sourceType: "PREPRINT",
        title,
        abstract,
        authors: authors.length > 0 ? authors : ["arXiv Author"],
        journal: `arXiv · ${primaryCategory}`,
        publishedAt: publishedRaw ? new Date(publishedRaw) : new Date(),
        url: `https://arxiv.org/abs/${arxivId}`,
        pdfUrl: `https://arxiv.org/pdf/${arxivId}.pdf`,
        citationCount: 0,
      });
    }

    return results;
  }

  private extractTag(block: string, tag: string): string {
    const match = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, "i"));
    return match ? match[1] : "";
  }

  private cleanText(text: string): string {
    return text
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/\s+/g, " ")
      .trim();
  }
}
