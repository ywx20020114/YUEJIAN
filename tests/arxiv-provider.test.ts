import { describe, expect, it } from "vitest";
import { ArxivLiteratureProvider } from "@/core/providers/arxiv-provider";

const SAMPLE_ARXIV_XML = `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom" xmlns:arxiv="http://arxiv.org/schemas/atom">
  <entry>
    <id>http://arxiv.org/abs/2601.09876v1</id>
    <published>2026-01-15T10:00:00Z</published>
    <title>High Mobility Rubrene Single-Crystal OFETs</title>
    <summary>We investigate charge transport in rubrene OFET devices with low contact resistance.</summary>
    <author><name>Alice Zhang</name></author>
    <author><name>Bob Li</name></author>
    <arxiv:primary_category term="cond-mat.mtrl-sci" />
  </entry>
</feed>`;

describe("ArxivLiteratureProvider", () => {
  it("应正确解析 arXiv Atom XML 并提取标准 RawExternalPaper", () => {
    const provider = new ArxivLiteratureProvider();
    const papers = provider.parseAtomFeed(SAMPLE_ARXIV_XML);

    expect(papers).toHaveLength(1);
    expect(papers[0].externalId).toBe("arxiv:2601.09876");
    expect(papers[0].arxivId).toBe("2601.09876");
    expect(papers[0].sourceType).toBe("PREPRINT");
    expect(papers[0].authors).toEqual(["Alice Zhang", "Bob Li"]);
    expect(papers[0].pdfUrl).toBe("https://arxiv.org/pdf/2601.09876.pdf");
  });
});
