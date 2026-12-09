import { describe, expect, it } from "vitest";
import { PubmedLiteratureProvider } from "@/core/providers/pubmed-provider";

const SAMPLE_PUBMED_XML = `<?xml version="1.0" ?>
<PubmedArticleSet>
  <PubmedArticle>
    <MedlineCitation>
      <PMID Version="1">41234567</PMID>
      <Article>
        <Journal>
          <ISOAbbreviation>Adv Mater</ISOAbbreviation>
          <JournalIssue>
            <PubDate><Year>2026</Year><Month>Feb</Month><Day>10</Day></PubDate>
          </JournalIssue>
        </Journal>
        <ArticleTitle>High-Transconductance n-Type OECTs Using Glycolated Polymers</ArticleTitle>
        <Abstract>
          <AbstractText Label="BACKGROUND">Mixed ionic-electronic conduction enables bioelectronic interfacing.</AbstractText>
          <AbstractText Label="RESULTS">We achieve stable OECT operation in aqueous electrolyte.</AbstractText>
        </Abstract>
        <AuthorList>
          <Author><LastName>Zhang</LastName><ForeName>Wei</ForeName></Author>
          <Author><LastName>Li</LastName><ForeName>Ming</ForeName></Author>
        </AuthorList>
      </Article>
    </MedlineCitation>
    <PubmedData>
      <ArticleIdList>
        <ArticleId IdType="doi">10.1002/adma.202600001</ArticleId>
        <ArticleId IdType="pmc">PMC1234567</ArticleId>
      </ArticleIdList>
    </PubmedData>
  </PubmedArticle>
</PubmedArticleSet>`;

describe("PubmedLiteratureProvider", () => {
  it("应正确解析 PubMed XML 并提取 DOI、PMC PDF 链接与完整分段摘要", () => {
    const provider = new PubmedLiteratureProvider();
    const papers = provider.parsePubmedXml(SAMPLE_PUBMED_XML);

    expect(papers).toHaveLength(1);
    expect(papers[0].externalId).toBe("doi:10.1002/adma.202600001");
    expect(papers[0].source).toBe("PUBMED");
    expect(papers[0].journal).toBe("Adv Mater");
    expect(papers[0].authors).toEqual(["Wei Zhang", "Ming Li"]);
    expect(papers[0].abstract).toContain("Mixed ionic-electronic conduction");
    expect(papers[0].pdfUrl).toBe("https://pmc.ncbi.nlm.nih.gov/articles/PMC1234567/pdf/");
  });
});
