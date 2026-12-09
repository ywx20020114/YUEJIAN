# 阅见 (YueJian) · 科研文献卡片式推荐与筛选平台

> **每天，阅见值得跟的论文。**

**阅见**是一款面向科研人员的移动优先 **PWA（渐进式 Web 应用）**，采用类似于小红书的双列卡片交互与极简克制的设计哲学，用于向研究者精准推送并筛选领域最新学术文献。首期聚焦**材料科学中的有机半导体（Organic Semiconductors）**方向。

> 为什么采用 **PWA + 国内零成本可移植架构**？
> - **免上架冷启动**：无需经历苹果 App Store / 国内各大安卓商店繁琐软著与审核流程，发一个链接即可在手机浏览器打开并“添加到主屏幕”，全屏无地址栏运行，体验高度接近原生 App。
> - **零供应商锁定**：默认本地 SQLite 零配置跑通，生产环境一行切换 PostgreSQL（支持 MemFire Cloud、Sealos、Zeabur 或腾讯云/阿里云轻量容器）。
> - **企业级可扩展性**：数据源、自动打标分类器、卡片速读总结器、推荐引擎均采用面向接口的适配器设计，方便后续扩展多学科、接入大模型摘要或微信一键登录。

---

## 核心功能特性

1. **科研账号体系与兴趣引导**
   - 基于 `scrypt` 加盐哈希 + `HttpOnly` JWT Cookie 的独立账号注册与登录；
   - 新用户注册后自动进入**有机半导体 8 大细分方向**兴趣选择（OPV、OLED、OFET、OECT、分子设计、形貌与物理、有机热电、柔性印刷），支持随时调整。
2. **可解释的多因子推荐流**
   - 综合**兴趣标签匹配度（55%）+ 时效性指数衰减（25%）+ 社区/引用热度（15%）+ 隐式正反馈（5%）**计算得分，每张卡片直观展示“命中兴趣 · OPV 光伏”等推荐理由。
3. **小红书式卡片交互与精读详情**
   - 双列均衡瀑布流卡片，克制展示：领域微标签、精炼卡片大字标题、一句话核心结论、期刊/来源、第一作者与即时点赞/收藏；
   - 点击弹出精读详情页：核心速读要点、中英文标题对照、原始 Abstract、一键复制引用格式、直达 PDF/DOI、同类延伸阅读。
4. **多维文献筛选与实时开放源同步**
   - 支持按**兴趣标签多选、发表时间（7天/30天/90天/全部）、文献类型（同行评审期刊 / arXiv 预印本）、排序模式（推荐/最新/最热）**及关键词全文检索；
   - 内置 **Crossref**（覆盖 *Adv. Mater.*, *Nature*, *JACS* 等主流期刊）与 **arXiv** 开放学术源直连同步脚本，无需付费 API。

---

## 快速启动（本地开发与内测）

```bash
# 1. 安装依赖
npm install

# 2. 生成 Prisma 客户端并初始化本地 SQLite 数据库
npx prisma generate
npx prisma db push

# 3. 写入有机半导体领域标签、测试账号与精选起始卡片
npm run db:seed

# 4. （可选）从 Crossref 与 arXiv 拉取最新真实文献入库
npm run sync:papers

# 5. 启动开发服务器
npm run dev
```

访问 `http://localhost:3000` 即可体验。
内置测试账号：`demo@yuejian.cn` / `yuejian2026`（登录弹窗内支持一键填入体验）。

---

## 目录结构

```text
yue_jian/
├── prisma/
│   ├── schema.prisma               # 数据库模型（兼容 SQLite 与 PostgreSQL）
│   └── seed.ts                     # 领域标签与精选起始数据初始化
├── scripts/
│   └── sync-papers.ts              # 独立 CLI 同步脚本（支持 Cron 定时调用）
├── src/
│   ├── app/
│   │   ├── api/                    # 企业级 RESTful API Route Handlers
│   │   ├── globals.css
│   │   ├── layout.tsx              # PWA Meta 与 Service Worker 注册
│   │   └── page.tsx                # SSR 首屏数据直出首页
│   ├── components/                 # 移动优先 UI 组件（瀑布流卡片/详情/筛选/登录）
│   ├── core/
│   │   ├── interfaces.ts           # 核心端口与适配器抽象契约
│   │   ├── taxonomy/               # 有机半导体领域标签词典（可扩展新学科）
│   │   ├── classifiers/            # 自动标签分类器
│   │   ├── providers/              # Crossref / arXiv / OpenAlex 外部数据源适配器
│   │   └── summarizers/            # 卡片速读生成器（支持无缝接入 LLM）
│   ├── lib/                        # Prisma 单例、安全加密、配置与统一响应封装
│   ├── services/                   # 文献同步、推荐引擎与用户服务编排层
│   └── types/domain.ts             # 前后端共享领域类型契约
├── tests/                          # Vitest 单元测试套件
├── docs/                           # 架构、API 与国内零成本部署指南
├── Dockerfile                      # 生产环境多阶段容器镜像
└── .github/workflows/sync-papers.yml # 每日自动同步文献工作流
```

---

## 文档导航

- [系统架构与二次开发扩展指南](docs/ARCHITECTURE.md)
- [REST API 接口契约文档](docs/API.md)
- [国内 0 成本部署、PWA 使用与资源上限指南](docs/DEPLOYMENT_CN.md)

---

## 常用运维与测试命令

```bash
npm run typecheck   # TypeScript 严格类型检查
npm run lint        # ESLint 代码规范检查
npm run test        # 运行 Vitest 单元测试
npm run build       # 构建生产级 Standalone 产物
```
