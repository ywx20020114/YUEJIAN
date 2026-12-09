# 系统架构与企业级扩展指南 (Architecture & Extension Guide)

## 1. 分层架构设计

阅见采用 **Clean Layered + Ports & Adapters（端口与适配器）** 架构，保证业务逻辑与外部基础设施解耦：

```text
[ PWA Mobile UI (src/components) ]
               │  REST / SSR
               ▼
[ API Route Handlers (src/app/api) ]  ── Zod 校验 + 统一 AppError 拦截
               │
               ▼
[ Application Services (src/services) ]
  ├── UserService                (账号/鉴权/兴趣画像)
  ├── WeightedRecommendationEngine (四段式推荐流水线：多路召回 -> 粗排 -> 精排 -> MMR混排)
  ├── IngestionService           (多源抓取/防重/打标/速读编排)
  └── BackgroundSyncScheduler    (6小时冷却巡检 + 启动定时 + 无感异步刷新)
               │
               ▼
[ Domain Interfaces & Adapters (src/core) ]
  ├── ILiteratureSourceProvider  ──> arXiv + Crossref + PubMed + DOAJ（默认直连）
  │                                + OpenAlex / Semantic Scholar（配置 Key 后激活）
  ├── Recommender Pipeline       ──> Recall / CoarseRanker / FineRanker / DiversityMixer (MMR)
  │                                + JournalTierEvaluator (S/A/B/C) + SparseSemanticVectorizer (TF-IDF)
  ├── ITagClassifier             ──> KeywordTagClassifier / [可扩展 Embedding 分类]
  └── IPaperSummarizer           ──> AdaptivePaperSummarizer (启发式 / LLM)
               │
               ▼
[ Persistence (Prisma ORM) ]     ──> SQLite (本地/单机) <-> PostgreSQL (国内云数据库)
```

---

## 2. 数据库 ER 模型

- `User` 1 ── N `UserInterest` N ── 1 `InterestTag`
- `Paper` 1 ── N `PaperTag` N ── 1 `InterestTag`
- `User` 1 ── N `UserInteraction` (`LIKE` | `BOOKMARK` | `DISMISS`) N ── 1 `Paper`
- `SyncLog`：记录每次外部数据源同步的状态、耗时与异常信息。

---

## 3. 常见扩展场景指引

### 场景 A：从“有机半导体”扩展到新学科（如钙钛矿、二维材料、固态电池）
1. 在 `src/core/taxonomy/` 下新建分类文件（例如 `perovskites.ts`），导出 `TaxonomyTagDefinition[]`，将 `category` 设为 `"钙钛矿光伏"`；
2. 在 `IngestionService.ensureTaxonomySeeded()` 中合并加载该列表；
3. 重新运行 `npm run db:seed` 与 `npm run sync:papers`，前后端及推荐系统会自动支持新学科分组，**无需修改任何推荐或卡片代码**。

### 场景 B：接入大模型生成高质量中文速读卡片
1. 在 `.env` 中配置任意兼容 OpenAI Chat Completions 协议的国内大模型接口：
   ```env
   LLM_API_BASE_URL="https://api.deepseek.com/v1"
   LLM_API_KEY="sk-xxxxxx"
   LLM_MODEL="deepseek-chat"
   ```
2. `AdaptivePaperSummarizer` 会自动检测配置并调用大模型生成 `cardHeadline`（26字内中文大标题）、`oneLineSummary` 和 3 条亮点；若额度耗尽或超时，会自动平滑降级到启发式提取器。

### 场景 C：新增学术数据源（如 Semantic Scholar / PubMed / CNKI）
1. 新建适配器类实现 `ILiteratureSourceProvider` 接口（位于 `src/core/interfaces.ts`）；
2. 将外部返回字段映射为标准 `RawExternalPaper`；
3. 在 `IngestionService` 构造函数 `providers` 数组中注册即可，DOI 与 `externalId` 防重机制会自动生效。

### 场景 D：从 PWA 打包为独立 App（Android APK / iOS IPA）
由于前端采用纯标准 Next.js Web 技术栈，后续如需上架应用商店，只需引入 **Capacitor**（`npx cap init`）指向部署好的 HTTPS 域名或静态导出包，即可生成原生壳应用并接入原生推送（Push Notifications）。
