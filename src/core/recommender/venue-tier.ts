/**
 * 学术期刊 / 会议等级评估器（面向材料与有机半导体及通用顶刊体系）。
 *
 * 将非标准化期刊名（含 PubMed 缩写如 "Adv Mater"、"Nat Mater"、"J Am Chem Soc" 及完整刊名）
 * 统一映射为 Tier S / A / B / C / PREPRINT 与归一化声誉分 [0, 1]。
 */

export interface VenueTierResult {
  tier: "S" | "A" | "B" | "C" | "PREPRINT";
  score: number;
  label: string;
}

const TIER_S_PATTERNS: RegExp[] = [
  /^nature$/i,
  /^science$/i,
  /nature\s+materials/i,
  /nat\s+mater/i,
  /nature\s+photonics/i,
  /nat\s+photon/i,
  /nature\s+electronics/i,
  /nat\s+electron/i,
  /nature\s+energy/i,
  /nat\s+energy/i,
  /nature\s+chemistry/i,
  /nat\s+chem\b/i,
  /nature\s+nanotechnology/i,
  /nat\s+nanotechnol/i,
  /^joule$/i,
  /^chem$/i,
];

const TIER_A_PATTERNS: RegExp[] = [
  /advanced\s+materials/i,
  /adv\s+mater\b/i,
  /advanced\s+energy\s+materials/i,
  /adv\s+energy\s+mater/i,
  /advanced\s+functional\s+materials/i,
  /adv\s+funct\s+mater/i,
  /journal\s+of\s+the\s+american\s+chemical\s+society/i,
  /j\s+am\s+chem\s+soc/i,
  /^jacs/i,
  /angewandte\s+chemie/i,
  /angew\s+chem/i,
  /science\s+advances/i,
  /sci\s+adv/i,
  /nature\s+communications/i,
  /nat\s+commun/i,
  /energy\s*&\s*environmental\s+science/i,
  /energy\s+environ\s+sci/i,
  /acs\s+nano/i,
  /nano\s+letters/i,
  /nano\s+lett\b/i,
  /materials\s+today/i,
  /^matter$/i,
  /advanced\s+science/i,
  /adv\s+sci\b/i,
  /acs\s+energy\s+lett/i,
  /chemical\s+reviews/i,
  /chem\s+soc\s+rev/i,
];

const TIER_B_PATTERNS: RegExp[] = [
  /chemistry\s+of\s+materials/i,
  /chem\s+mater\b/i,
  /chemical\s+science/i,
  /chem\s+sci\b/i,
  /acs\s+applied\s+materials/i,
  /acs\s+appl\s+mater/i,
  /journal\s+of\s+materials\s+chemistry/i,
  /j\s+mater\s+chem/i,
  /^small$/i,
  /macromolecules/i,
  /organic\s+electronics/i,
  /org\s+electron/i,
  /npj\s+flexible\s+electronics/i,
  /solar\s+rrl/i,
  /journal\s+of\s+physical\s+chemistry\s+letters/i,
  /j\s+phys\s+chem\s+lett/i,
  /biosensors\s+and\s+bioelectronics/i,
  /applied\s+physics\s+letters/i,
  /appl\s+phys\s+lett/i,
  /physical\s+review/i,
  /phys\s+rev/i,
  /synthetic\s+metals/i,
  /nanoscale/i,
];

export class JournalTierEvaluator {
  public static evaluate(journalRaw: string, sourceType: string): VenueTierResult {
    const clean = journalRaw
      .replace(/·\s*curated/i, "")
      .replace(/[.,]/g, " ")
      .replace(/\s+/g, " ")
      .trim();

    if (sourceType === "PREPRINT" || /^arxiv/i.test(clean)) {
      return { tier: "PREPRINT", score: 0.42, label: "预印本" };
    }

    if (TIER_S_PATTERNS.some((re) => re.test(clean))) {
      return { tier: "S", score: 1.0, label: "顶刊 S" };
    }
    if (TIER_A_PATTERNS.some((re) => re.test(clean))) {
      return { tier: "A", score: 0.85, label: "顶刊 A" };
    }
    if (TIER_B_PATTERNS.some((re) => re.test(clean))) {
      return { tier: "B", score: 0.68, label: "高水平期刊" };
    }

    return { tier: "C", score: 0.50, label: "同行评审期刊" };
  }
}
