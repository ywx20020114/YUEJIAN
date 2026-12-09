import type { TagKeywordRule } from "../../types/domain";

/**
 * 有机半导体（Organic Semiconductors）领域兴趣标签知识体系。
 *
 * 扩展性说明：
 * 如需扩展到钙钛矿、二维材料、固态电池或 AI4Materials 等新学科，
 * 只需按相同结构追加 TaxonomyTagDefinition 并在数据库同步即可，无需改动推荐或前端代码。
 */

export interface TaxonomyTagDefinition {
  slug: string;
  name: string;
  shortName: string;
  category: string;
  description: string;
  colorToken: "rose" | "indigo" | "amber" | "emerald" | "violet" | "cyan" | "orange" | "teal";
  sortOrder: number;
  rules: TagKeywordRule[];
  /** 用于外部学术 API 定期拉取该细分方向最新文献的检索词 */
  ingestionQueries: {
    arxiv: string;
    crossref: string;
    /** 精确简短核心词，适配 PubMed / DOAJ 等默认 AND 匹配的检索接口 */
    keyword: string;
  };
}

export const ORGANIC_SEMICONDUCTOR_TAXONOMY: TaxonomyTagDefinition[] = [
  {
    slug: "opv",
    name: "有机太阳能电池 (OPV)",
    shortName: "OPV 光伏",
    category: "有机半导体",
    description: "非富勒烯受体 (NFA)、体异质结形貌调控、叠层光伏与高光电转换效率 (PCE) 器件。",
    colorToken: "amber",
    sortOrder: 1,
    rules: [
      { term: "organic solar cell", weight: 3.0 },
      { term: "organic photovoltaic", weight: 3.0 },
      { term: "non-fullerene acceptor", weight: 2.5 },
      { term: "bulk heterojunction", weight: 2.2 },
      { term: "opv", weight: 2.0 },
      { term: "power conversion efficiency", weight: 1.6 },
      { term: "y6", weight: 1.8 },
      { term: "pm6", weight: 1.8 },
      { term: "photovoltaic", weight: 1.4 },
      { term: "solid additive", weight: 1.5 },
    ],
    ingestionQueries: {
      arxiv: 'all:"organic solar cell" OR all:"organic photovoltaic" OR all:"non-fullerene acceptor"',
      crossref: "organic solar cell non-fullerene acceptor photovoltaic",
      keyword: "organic solar cell",
    },
  },
  {
    slug: "oled",
    name: "有机发光二极管 (OLED)",
    shortName: "OLED 发光",
    category: "有机半导体",
    description: "热活化延迟荧光 (TADF)、窄谱带多重共振 (MR-TADF)、超荧光与高稳定性蓝光器件。",
    colorToken: "rose",
    sortOrder: 2,
    rules: [
      { term: "oled", weight: 3.0 },
      { term: "organic light-emitting", weight: 3.0 },
      { term: "tadf", weight: 2.8 },
      { term: "thermally activated delayed fluorescence", weight: 2.8 },
      { term: "mr-tadf", weight: 2.8 },
      { term: "electroluminescence", weight: 2.0 },
      { term: "external quantum efficiency", weight: 1.6 },
      { term: "hyperfluorescence", weight: 2.4 },
      { term: "phosphorescent", weight: 1.8 },
      { term: "triplet-triplet", weight: 1.6 },
    ],
    ingestionQueries: {
      arxiv: 'all:"organic light-emitting" OR all:"TADF" OR all:"OLED"',
      crossref: "organic light-emitting diode TADF electroluminescence",
      keyword: "organic light-emitting diode",
    },
  },
  {
    slug: "ofet",
    name: "有机场效应晶体管 (OFET)",
    shortName: "OFET 晶体管",
    category: "有机半导体",
    description: "高迁移率共轭小分子/聚合物、单晶器件、接触电阻优化与逻辑电路集成。",
    colorToken: "indigo",
    sortOrder: 3,
    rules: [
      { term: "ofet", weight: 3.0 },
      { term: "organic field-effect transistor", weight: 3.0 },
      { term: "organic thin-film transistor", weight: 2.8 },
      { term: "otft", weight: 2.5 },
      { term: "carrier mobility", weight: 2.0 },
      { term: "charge transport", weight: 1.8 },
      { term: "contact resistance", weight: 2.0 },
      { term: "dntt", weight: 2.2 },
      { term: "rubrene", weight: 2.2 },
      { term: "transistor", weight: 1.4 },
    ],
    ingestionQueries: {
      arxiv: 'all:"organic field-effect transistor" OR all:"OFET" OR all:"organic transistor"',
      crossref: "organic field-effect transistor carrier mobility",
      keyword: "organic field-effect transistor",
    },
  },
  {
    slug: "oect",
    name: "有机电化学晶体管 (OECT)",
    shortName: "OECT 生物电子",
    category: "有机半导体",
    description: "混合离子-电子传输 (MIEC)、PEDOT:PSS、神经形态突触器件与生物传感接口。",
    colorToken: "emerald",
    sortOrder: 4,
    rules: [
      { term: "oect", weight: 3.0 },
      { term: "organic electrochemical transistor", weight: 3.0 },
      { term: "mixed ionic-electronic", weight: 2.6 },
      { term: "pedot:pss", weight: 2.2 },
      { term: "transconductance", weight: 2.2 },
      { term: "neuromorphic", weight: 1.8 },
      { term: "bioelectronics", weight: 1.8 },
      { term: "ion-electron", weight: 1.8 },
      { term: "synaptic", weight: 1.5 },
    ],
    ingestionQueries: {
      arxiv: 'all:"organic electrochemical transistor" OR all:"OECT" OR all:"mixed ionic-electronic"',
      crossref: "organic electrochemical transistor mixed ionic-electronic",
      keyword: "organic electrochemical transistor",
    },
  },
  {
    slug: "osc-synthesis",
    name: "分子设计与有机合成",
    shortName: "分子设计",
    category: "有机半导体",
    description: "共轭聚合物、n型/双极性受体单元、侧链工程、能级调控与绿色合成路线。",
    colorToken: "violet",
    sortOrder: 5,
    rules: [
      { term: "conjugated polymer", weight: 2.6 },
      { term: "organic semiconductor", weight: 2.2 },
      { term: "n-type", weight: 2.0 },
      { term: "molecular design", weight: 2.2 },
      { term: "side-chain", weight: 2.2 },
      { term: "donor-acceptor", weight: 2.0 },
      { term: "homo", weight: 1.6 },
      { term: "lumo", weight: 1.6 },
      { term: "polymerization", weight: 1.8 },
      { term: "synthesis", weight: 1.4 },
    ],
    ingestionQueries: {
      arxiv: 'all:"conjugated polymer" AND all:"organic semiconductor"',
      crossref: "conjugated polymer organic semiconductor molecular design",
      keyword: "conjugated polymer semiconductor",
    },
  },
  {
    slug: "morphology-physics",
    name: "薄膜形貌与器件物理",
    shortName: "形貌与物理",
    category: "有机半导体",
    description: "分子π-π堆积、GIWAXS 表征、激子解离动力学、电荷复合与界面工程。",
    colorToken: "cyan",
    sortOrder: 6,
    rules: [
      { term: "giwaxs", weight: 2.8 },
      { term: "morphology", weight: 2.2 },
      { term: "exciton", weight: 2.2 },
      { term: "charge transfer", weight: 2.0 },
      { term: "recombination", weight: 1.8 },
      { term: "pi-pi stacking", weight: 2.4 },
      { term: "crystallinity", weight: 2.0 },
      { term: "phase separation", weight: 2.2 },
      { term: "transient absorption", weight: 2.2 },
      { term: "molecular packing", weight: 2.4 },
    ],
    ingestionQueries: {
      arxiv: 'all:"organic semiconductor" AND (all:"exciton" OR all:"charge transport" OR all:"morphology")',
      crossref: "organic semiconductor morphology exciton GIWAXS charge transport",
      keyword: "organic semiconductor",
    },
  },
  {
    slug: "ote",
    name: "有机热电材料 (OTE)",
    shortName: "有机热电",
    category: "有机半导体",
    description: "化学掺杂机制、Seebeck 系数与电导率协同优化、n型有机热电与柔性发电器件。",
    colorToken: "orange",
    sortOrder: 7,
    rules: [
      { term: "organic thermoelectric", weight: 3.0 },
      { term: "thermoelectric", weight: 2.4 },
      { term: "seebeck", weight: 2.8 },
      { term: "power factor", weight: 2.2 },
      { term: "molecular doping", weight: 2.4 },
      { term: "doping efficiency", weight: 2.2 },
      { term: "zt", weight: 1.8 },
      { term: "thermal conductivity", weight: 1.6 },
    ],
    ingestionQueries: {
      arxiv: 'all:"organic thermoelectric" OR (all:"thermoelectric" AND all:"conjugated polymer")',
      crossref: "organic thermoelectric Seebeck molecular doping",
      keyword: "organic thermoelectric",
    },
  },
  {
    slug: "flexible-wearable",
    name: "柔性可穿戴与印刷电子",
    shortName: "柔性印刷",
    category: "有机半导体",
    description: "本征可拉伸半导体、电子皮肤 (e-skin)、大面积卷对卷涂布与喷墨打印工艺。",
    colorToken: "teal",
    sortOrder: 8,
    rules: [
      { term: "stretchable", weight: 2.8 },
      { term: "flexible electronics", weight: 2.4 },
      { term: "wearable", weight: 2.2 },
      { term: "e-skin", weight: 2.6 },
      { term: "inkjet printing", weight: 2.5 },
      { term: "roll-to-roll", weight: 2.4 },
      { term: "blade coating", weight: 2.2 },
      { term: "elastomer", weight: 2.0 },
      { term: "skin-like", weight: 2.4 },
    ],
    ingestionQueries: {
      arxiv: 'all:"stretchable" AND all:"organic semiconductor"',
      crossref: "stretchable organic semiconductor wearable printed electronics",
      keyword: "stretchable organic electronics",
    },
  },
];
