import type { IPaperSummarizer, PaperSummaryOutput } from "@/core/interfaces";
import { appConfig } from "@/lib/config";
import type { RawExternalPaper } from "@/types/domain";

/**
 * 自适应文献卡片速读生成器。
 *
 * - 当配置了 LLM_API_KEY + LLM_API_BASE_URL 时，自动调用兼容 OpenAI 格式的大模型接口，
 *   生成小红书风格的精炼中文卡片标题与 3 条结构化实验/机理要点；
 * - 零成本默认模式（未配置 LLM）下，使用面向有机半导体文献的启发式摘要提取器，
 *   自动提炼性能指标句子（如 PCE、迁移率、EQE、ZT、gm 等）并生成高可读卡片内容。
 */
export class AdaptivePaperSummarizer implements IPaperSummarizer {
  private readonly tagLabelMap: Record<string, string> = {
    opv: "OPV 光伏",
    oled: "OLED 发光",
    ofet: "OFET 晶体管",
    oect: "OECT 生物电子",
    "osc-synthesis": "分子设计",
    "morphology-physics": "形貌与物理",
    ote: "有机热电",
    "flexible-wearable": "柔性可穿戴",
  };

  public async summarize(
    paper: RawExternalPaper,
    matchedTags: string[]
  ): Promise<PaperSummaryOutput> {
    if (appConfig.llm.apiKey && appConfig.llm.baseUrl) {
      try {
        const llmResult = await this.summarizeWithLLM(paper, matchedTags);
        if (llmResult) return llmResult;
      } catch (err) {
        console.warn("[Summarizer] LLM 调用失败，自动降级为启发式速读生成:", err);
      }
    }
    return this.summarizeHeuristically(paper, matchedTags);
  }

  private async summarizeWithLLM(
    paper: RawExternalPaper,
    matchedTags: string[]
  ): Promise<PaperSummaryOutput | null> {
    const endpoint = `${appConfig.llm.baseUrl.replace(/\/$/, "")}/chat/completions`;
    const prompt = [
      "请作为有机半导体领域的资深科研助手，将以下英文论文信息提炼为适合移动端卡片阅读的中文速读卡片。",
      "严格输出 JSON，包含字段：",
      '1. "cardHeadline": 不超过 26 个汉字的精炼亮点标题，直击核心材料/性能突破；',
      '2. "oneLineSummary": 不超过 60 个汉字的一句话核心结论；',
      '3. "highlights": 包含 3 条简明要点的字符串数组（每条不超过 45 字，分别涵盖材料/方法、关键指标、机理意义）。',
      `标签领域: ${matchedTags.join(", ")}`,
      `英文标题: ${paper.title}`,
      `英文摘要: ${paper.abstract.slice(0, 1500)}`,
    ].join("\n");

    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${appConfig.llm.apiKey}`,
      },
      body: JSON.stringify({
        model: appConfig.llm.model,
        messages: [{ role: "user", content: prompt }],
        temperature: 0.3,
        response_format: { type: "json_object" },
      }),
      signal: AbortSignal.timeout(15000),
    });

    if (!response.ok) return null;
    const json = await response.json();
    const content = json?.choices?.[0]?.message?.content;
    if (!content) return null;

    const parsed = JSON.parse(content);
    if (
      typeof parsed.cardHeadline === "string" &&
      typeof parsed.oneLineSummary === "string" &&
      Array.isArray(parsed.highlights)
    ) {
      return {
        cardHeadline: parsed.cardHeadline.slice(0, 48),
        oneLineSummary: parsed.oneLineSummary.slice(0, 120),
        highlights: parsed.highlights.slice(0, 3).map(String),
      };
    }
    return null;
  }

  private summarizeHeuristically(
    paper: RawExternalPaper,
    matchedTags: string[]
  ): PaperSummaryOutput {
    const primarySlug = matchedTags[0] || "osc-synthesis";
    const primaryLabel = this.tagLabelMap[primarySlug] || "有机半导体";
    const cleanTitle = paper.title.replace(/\s+/g, " ").trim();

    // 按句拆分摘要，优先挑选包含关键定量指标或结论词的句子
    const sentences = paper.abstract
      .replace(/\s+/g, " ")
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 24);

    const metricPattern =
      /(\d+(\.\d+)?\s*(%|cm2|cm²|v−1|v-1|cd\/a|lm\/w|s\/cm|μw|mw|ms|nm|ev|k\b)|pce|eqe|mobility|transconductance|seebeck|power factor|zt\b|record|breakthrough|achieve|demonstrate|exhibit)/i;

    const scoredSentences = sentences.map((sentence, idx) => {
      let weight = 0;
      if (metricPattern.test(sentence)) weight += 4;
      if (/^(here,|in this work,|we report|we demonstrate|this study)/i.test(sentence)) {
        weight += 2;
      }
      if (idx === sentences.length - 1) weight += 1.5;
      return { sentence, weight };
    });

    scoredSentences.sort((a, b) => b.weight - a.weight);

    const topSentences = scoredSentences.slice(0, 3).map((s) => s.sentence);
    const metricMatch = paper.abstract.match(
      /(\d+(?:\.\d+)?\s*(?:%|cm²\s*V⁻¹\s*s⁻¹|cm2\/Vs|cm\^2\/Vs|S\/cm|cd\/A|mS))/i
    );

    const cardHeadline = metricMatch
      ? `【${primaryLabel}】关键指标达 ${metricMatch[1]}：${cleanTitle.slice(0, 56)}${cleanTitle.length > 56 ? "..." : ""}`
      : `【${primaryLabel}】${cleanTitle.slice(0, 68)}${cleanTitle.length > 68 ? "..." : ""}`;

    const oneLineSummary =
      topSentences[0] ||
      `${paper.journal} 最新发表研究，聚焦${primaryLabel}方向的结构与性能调控。`;

    const highlights =
      topSentences.length > 0
        ? topSentences
        : [
            `发表于 ${paper.journal}，属于${primaryLabel}前沿研究。`,
            "可在详情页查看完整英文摘要与原文 PDF 链接。",
          ];

    return {
      cardHeadline,
      oneLineSummary:
        oneLineSummary.length > 180
          ? `${oneLineSummary.slice(0, 177)}...`
          : oneLineSummary,
      highlights,
    };
  }
}
