import { describe, expect, it } from "vitest";
import { KeywordTagClassifier } from "@/core/classifiers/keyword-classifier";
import { ORGANIC_SEMICONDUCTOR_TAXONOMY } from "@/core/taxonomy/organic-semiconductors";

describe("KeywordTagClassifier", () => {
  const classifier = new KeywordTagClassifier();
  const rules = ORGANIC_SEMICONDUCTOR_TAXONOMY.map((t) => ({
    slug: t.slug,
    rules: t.rules,
  }));

  it("应准确识别有机太阳能电池 (OPV) 相关文献并赋予高置信度", () => {
    const matches = classifier.classify(
      "High-Efficiency Organic Solar Cells Based on Non-Fullerene Acceptor Y6",
      "We fabricate bulk heterojunction organic photovoltaic devices achieving power conversion efficiency over 19% with PM6 donor.",
      rules
    );

    expect(matches.length).toBeGreaterThan(0);
    expect(matches[0].tagSlug).toBe("opv");
    expect(matches[0].confidence).toBeGreaterThan(0.7);
  });

  it("应准确区分 OECT 混合离子电子器件与普通 OFET", () => {
    const matches = classifier.classify(
      "Mixed Ionic-Electronic Conduction in PEDOT:PSS Organic Electrochemical Transistors",
      "High transconductance OECT devices for neuromorphic bioelectronics applications.",
      rules
    );

    expect(matches[0].tagSlug).toBe("oect");
    expect(matches.length).toBeLessThanOrEqual(3);
  });

  it("与有机半导体完全无关的文本不应强行匹配标签", () => {
    const matches = classifier.classify(
      "Quantum Error Correction on Superconducting Qubits",
      "Surface code logical fidelity improvements in cryogenic microwave resonators.",
      rules
    );

    expect(matches).toEqual([]);
  });
});
