import { PrismaClient } from "@prisma/client";
import { ORGANIC_SEMICONDUCTOR_TAXONOMY } from "../src/core/taxonomy/organic-semiconductors";
import { hashPassword } from "../src/lib/password";

const prisma = new PrismaClient();

interface CuratedSeedPaper {
  externalId: string;
  sourceType: "JOURNAL" | "PREPRINT";
  title: string;
  cardHeadline: string;
  oneLineSummary: string;
  highlights: string[];
  abstract: string;
  authors: string[];
  journal: string;
  daysAgo: number;
  url: string;
  pdfUrl?: string;
  citationCount: number;
  likeCount: number;
  bookmarkCount: number;
  tags: Array<{ slug: string; confidence: number }>;
}

const CURATED_STARTER_PAPERS: CuratedSeedPaper[] = [
  {
    externalId: "curated:osc-opv-01",
    sourceType: "JOURNAL",
    title:
      "Asymmetric Non-Fullerene Acceptors with Alkylsilyl Side Chains Enable Over 19.5% Efficiency in Binary Organic Solar Cells",
    cardHeadline: "含不对称烷基硅侧链的非富勒烯受体实现超 19.5% 效率的二元有机太阳能电池",
    oneLineSummary:
      "通过在 Y 系列非富勒烯受体引入不对称烷基硅侧链，抑制过度聚集并优化共混膜垂直相分离，实现低能量损失与高填充因子。",
    highlights: [
      "材料策略：在 Y6 骨架末端引入空间位阻适中的不对称三异丙基硅烷基侧链。",
      "器件指标：与 PM6 共混后单结二元器件 PCE 达 19.52%，FF 提升至 81.4%。",
      "物理机理：GIWAXS 证实面内/面外 π-π 堆积更有序，非辐射复合损失降至 0.19 eV。",
    ],
    abstract:
      "Fine-tuning the molecular packing and phase separation of non-fullerene acceptors (NFAs) remains critical for high-efficiency organic solar cells (OSCs). Here we design an asymmetric NFA incorporating bulky alkylsilyl side chains, achieving balanced crystallinity and suppressed non-radiative recombination losses in PM6-based bulk heterojunction blends, yielding a power conversion efficiency exceeding 19.5%.",
    authors: ["L. Chen", "Y. Zhang", "W. Li", "H. Wang"],
    journal: "Advanced Materials · Curated",
    daysAgo: 2,
    url: "https://arxiv.org/list/cond-mat.mtrl-sci/recent",
    citationCount: 18,
    likeCount: 42,
    bookmarkCount: 29,
    tags: [
      { slug: "opv", confidence: 0.98 },
      { slug: "osc-synthesis", confidence: 0.85 },
      { slug: "morphology-physics", confidence: 0.78 },
    ],
  },
  {
    externalId: "curated:osc-oled-01",
    sourceType: "JOURNAL",
    title:
      "Multi-Resonance TADF Emitters with Suppressing Aggregation-Caused Quenching for Narrowband Deep-Blue OLEDs",
    cardHeadline: "抑制聚集诱导淬灭的刚性硼氮多重共振 MR-TADF 分子用于窄谱带深蓝光 OLED",
    oneLineSummary:
      "借助位阻基团屏蔽硼氮杂环平面相互作用，在保持 18 nm 超窄半峰宽的同时显著抑制高掺杂浓度下的滚降。",
    highlights: [
      "分子设计：在 B/N 多重共振核外围构筑三维螺环屏蔽单元。",
      "器件性能：峰值发射 462 nm，FWHM 仅 18 nm，最大 EQE 达 31.4%。",
      "稳定性提升：1000 cd m⁻² 高亮度下效率滚降大幅减缓，满足高清显示色纯度要求。",
    ],
    abstract:
      "Developing narrowband deep-blue thermally activated delayed fluorescence (TADF) emitters with suppressed efficiency roll-off is essential for next-generation OLED displays. By peripherally encapsulating a rigid boron-nitrogen multi-resonance (MR-TADF) core, intermolecular pi-pi stacking is effectively blocked, delivering an external quantum efficiency above 31% with a full-width at half-maximum of 18 nm.",
    authors: ["K. Sato", "M. Liu", "J. Park"],
    journal: "Nature Photonics · Curated",
    daysAgo: 4,
    url: "https://arxiv.org/list/physics.app-ph/recent",
    citationCount: 24,
    likeCount: 37,
    bookmarkCount: 25,
    tags: [
      { slug: "oled", confidence: 0.99 },
      { slug: "osc-synthesis", confidence: 0.82 },
    ],
  },
  {
    externalId: "curated:osc-ofet-01",
    sourceType: "PREPRINT",
    title:
      "Reducing Contact Resistance in Solution-Sheared Organic Field-Effect Transistors via Self-Assembled Dipole Monolayers",
    cardHeadline: "通过自组装偶极单分子层降低溶液刮涂有机场效应晶体管（OFET）的接触电阻",
    oneLineSummary:
      "利用氟代膦酸偶极 SAM 精确对齐金电极功函数与并苯类半导体 HOMO 能级，突破短沟道 OFET 频率瓶颈。",
    highlights: [
      "界面工程：室温溶液刮涂结合两亲性偶极分子自组装修饰源漏电极。",
      "核心指标：接触电阻 Rc 降至 45 Ω·cm，有效载流子迁移率达 14.2 cm² V⁻¹ s⁻¹。",
      "应用价值：支持兆赫兹级柔性逻辑反相器稳定工作。",
    ],
    abstract:
      "Contact resistance limits the switching speed and scaling of organic field-effect transistors (OFETs). Here we demonstrate a self-assembled dipole monolayer engineering strategy at metal-semiconductor interfaces in solution-sheared small-molecule films, lowering contact resistance by an order of magnitude and enabling intrinsic-like charge transport.",
    authors: ["X. Zhou", "R. Muller", "T. Kim"],
    journal: "arXiv · cond-mat.mtrl-sci",
    daysAgo: 1,
    url: "https://arxiv.org/list/cond-mat.mtrl-sci/recent",
    citationCount: 6,
    likeCount: 28,
    bookmarkCount: 19,
    tags: [
      { slug: "ofet", confidence: 0.97 },
      { slug: "morphology-physics", confidence: 0.72 },
    ],
  },
  {
    externalId: "curated:osc-oect-01",
    sourceType: "JOURNAL",
    title:
      "Glycolated n-Type Conjugated Polymers with Balanced Ion Uptake and Electronic Mobility for Complementary OECTs",
    cardHeadline: "兼具平衡离子摄取与电子迁移率的乙二醇化 n 型共轭聚合物用于互补型 OECT 器件",
    oneLineSummary:
      "平衡亲水乙二醇侧链比例以抑制水合过度溶胀，解决 n 型 OECT 在生理盐水中电导率衰减与响应滞后难题。",
    highlights: [
      "分子调控：共聚引入混合烷基/低聚乙二醇侧链控制水分子渗透量。",
      "器件表现：n 型 OECT μC* 达 48 F cm⁻¹ V⁻¹ s⁻¹，与 p 型器件匹配构建互补放大器。",
      "生物兼容：连续脉冲循环 5000 次性能保持率 >94%。",
    ],
    abstract:
      "High-performance n-type organic electrochemical transistors (OECTs) lag behind their p-type counterparts due to excessive hydration-induced structural disorder. By optimizing glycolated side-chain density on naphthalene diimide-based conjugated polymers, balanced mixed ionic-electronic conduction is achieved for bioelectronic sensing and neuromorphic circuits.",
    authors: ["A. Rossi", "Y. Wu", "S. Patel"],
    journal: "Nature Materials · Curated",
    daysAgo: 6,
    url: "https://arxiv.org/list/cond-mat.soft/recent",
    citationCount: 31,
    likeCount: 51,
    bookmarkCount: 41,
    tags: [
      { slug: "oect", confidence: 0.99 },
      { slug: "osc-synthesis", confidence: 0.75 },
    ],
  },
  {
    externalId: "curated:osc-ote-01",
    sourceType: "JOURNAL",
    title:
      "Sequential Molecular Doping in Planar Conjugated Polymers Breaks the Trade-off Between Electrical Conductivity and Seebeck Coefficient",
    cardHeadline: "平面共轭聚合物中的分步分子掺杂打破电导率与 Seebeck 系数的权衡限制",
    oneLineSummary:
      "通过晶区保留-无定形区精准掺杂策略，在极高载流子浓度下保持高迁移率与能量过滤效应。",
    highlights: [
      "工艺亮点：正交溶剂分步掺杂保持主链共轭平面性与高度取向薄膜结构。",
      "热电指标：室温功率因子突破 680 μW m⁻¹ K⁻²，ZT 值接近 0.52。",
      "机理洞察：瞬态光谱与霍尔测试揭示高能载流子输运通道得以完整保留。",
    ],
    abstract:
      "Organic thermoelectric (OTE) materials typically suffer from an inverse correlation between electrical conductivity and Seebeck coefficient upon heavy doping. Using sequential molecular doping in highly planar conjugated polymers, dopant counterions are selectively accommodated without disrupting pi-pi crystallites, yielding exceptional thermoelectric power factors.",
    authors: ["Z. Sun", "D. Di", "C. Huang"],
    journal: "JACS · Curated",
    daysAgo: 9,
    url: "https://arxiv.org/list/cond-mat.mtrl-sci/recent",
    citationCount: 15,
    likeCount: 23,
    bookmarkCount: 17,
    tags: [
      { slug: "ote", confidence: 0.98 },
      { slug: "morphology-physics", confidence: 0.8 },
    ],
  },
  {
    externalId: "curated:osc-flex-01",
    sourceType: "JOURNAL",
    title:
      "Intrinsically Stretchable Organic Semiconductor Nanofibril Networks for Imperceptible Skin-Like Electronics",
    cardHeadline: "用于无感类皮肤电子器件的本征可拉伸有机半导体纳米纤维网络",
    oneLineSummary:
      "将共轭聚合物纳米限域在热塑性弹性体中形成贯穿纤维网络，兼具优异机械韧性与大面积喷墨打印适性。",
    highlights: [
      "微结构设计：基于相分离调控构筑半导体纳米纤维渗流网络。",
      "力学电学双优：100% 拉伸应变下迁移率维持 >2.1 cm² V⁻¹ s⁻¹，循环 1000 次无裂纹。",
      "集成演示：全打印皮肤贴附式心电放大阵列成功运行。",
    ],
    abstract:
      "Achieving both high charge-carrier mobility and tissue-like stretchability remains a central goal for wearable organic electronics. By confining conjugated polymer chains into interconnected nanofibril networks embedded in an elastomeric matrix, strain-resilient organic transistors and printed e-skin arrays are fabricated at scale.",
    authors: ["J. Bao", "H. Wang", "M. Zhao"],
    journal: "Science Advances · Curated",
    daysAgo: 12,
    url: "https://arxiv.org/list/physics.app-ph/recent",
    citationCount: 27,
    likeCount: 46,
    bookmarkCount: 33,
    tags: [
      { slug: "flexible-wearable", confidence: 0.97 },
      { slug: "ofet", confidence: 0.78 },
      { slug: "morphology-physics", confidence: 0.74 },
    ],
  },
];

async function main() {
  console.log("==> 1. 初始化有机半导体领域兴趣标签体系...");
  const tagMap = new Map<string, string>();
  for (const item of ORGANIC_SEMICONDUCTOR_TAXONOMY) {
    const tag = await prisma.interestTag.upsert({
      where: { slug: item.slug },
      update: {
        name: item.name,
        shortName: item.shortName,
        category: item.category,
        description: item.description,
        colorToken: item.colorToken,
        sortOrder: item.sortOrder,
        keywordsJson: JSON.stringify(item.rules),
      },
      create: {
        slug: item.slug,
        name: item.name,
        shortName: item.shortName,
        category: item.category,
        description: item.description,
        colorToken: item.colorToken,
        sortOrder: item.sortOrder,
        keywordsJson: JSON.stringify(item.rules),
      },
    });
    tagMap.set(tag.slug, tag.id);
  }

  console.log("==> 2. 创建默认测试科研账号 (demo@yuejian.cn / yuejian2026)...");
  const demoPasswordHash = await hashPassword("yuejian2026");
  const demoUser = await prisma.user.upsert({
    where: { email: "demo@yuejian.cn" },
    update: {},
    create: {
      email: "demo@yuejian.cn",
      passwordHash: demoPasswordHash,
      displayName: "林研究员",
      affiliation: "有机光电材料课题组",
      role: "RESEARCHER",
      onboardingCompleted: true,
    },
  });

  const defaultDemoSlugs = ["opv", "ofet", "morphology-physics"];
  for (const slug of defaultDemoSlugs) {
    const tagId = tagMap.get(slug);
    if (!tagId) continue;
    await prisma.userInterest.upsert({
      where: { userId_tagId: { userId: demoUser.id, tagId } },
      update: {},
      create: { userId: demoUser.id, tagId, weight: 1.0 },
    });
  }

  console.log("==> 3. 写入有机半导体代表性精选卡片文献...");
  for (const item of CURATED_STARTER_PAPERS) {
    const publishedAt = new Date(Date.now() - item.daysAgo * 24 * 60 * 60 * 1000);
    const paper = await prisma.paper.upsert({
      where: { externalId: item.externalId },
      update: {
        cardHeadline: item.cardHeadline,
      },
      create: {
        externalId: item.externalId,
        source: "CURATED",
        sourceType: item.sourceType,
        title: item.title,
        cardHeadline: item.cardHeadline,
        oneLineSummary: item.oneLineSummary,
        highlightsJson: JSON.stringify(item.highlights),
        abstract: item.abstract,
        authorsJson: JSON.stringify(item.authors),
        journal: item.journal,
        publishedAt,
        url: item.url,
        pdfUrl: item.pdfUrl ?? null,
        citationCount: item.citationCount,
        likeCount: item.likeCount,
        bookmarkCount: item.bookmarkCount,
      },
    });

    for (const tagRef of item.tags) {
      const tagId = tagMap.get(tagRef.slug);
      if (!tagId) continue;
      await prisma.paperTag.upsert({
        where: { paperId_tagId: { paperId: paper.id, tagId } },
        update: { confidence: tagRef.confidence },
        create: {
          paperId: paper.id,
          tagId,
          confidence: tagRef.confidence,
        },
      });
    }
  }

  console.log("==> Seed 完成！");
}

main()
  .catch((err) => {
    console.error("Seed 失败:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
