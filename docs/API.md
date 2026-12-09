# REST API 接口规范文档

所有接口均返回统一 JSON 信封格式：
- 成功：`{ "ok": true, "data": ... }`
- 失败：`{ "ok": false, "error": { "code": "ERROR_CODE", "message": "可读中文提示" } }`

---

## 1. 健康检查与监控
- **`GET /api/health`**
  - 返回数据库连通性、`paperCount`、`tagCount`、最近一次同步时间与状态。

## 2. 用户认证与兴趣画像
- **`POST /api/auth/send-code`**
  - Body: `{ email }`
  - 向注册邮箱发送 6 位数字验证码（60 秒冷却、10 分钟有效、最多 5 次错误锁死）；本地未配 SMTP 时仅在非生产环境打印至控制台并返回测试提示。
- **`POST /api/auth/register`**
  - Body: `{ email, code, password, displayName, affiliation? }`
  - 核验 6 位邮箱验证码后创建账号，并自动识别学术域名（`.edu.cn` / `.ac.cn` 等），成功后下发 `HttpOnly` 会话 Cookie (`yuejian_session`)。
- **`POST /api/auth/login`**
  - Body: `{ email, password }`
- **`POST /api/auth/logout`**
  - 清除会话 Cookie。
- **`GET /api/auth/me`**
  - 返回当前已登录用户完整档案与已选兴趣标签（未登录返回 `{ user: null }`）。
- **`GET /api/tags`**
  - 返回全部可用领域标签及每个标签当前关联文献数。
- **`PUT /api/user/interests`**（需登录）
  - Body: `{ tagSlugs: string[] }`
  - 全量更新用户兴趣标签并标记完成新手引导。

## 3. 文献推荐流、详情与交互
- **`GET /api/papers`**
  - Query 参数：
    - `tags`: 逗号分隔标签 slug（如 `opv,ofet`）
    - `search`: 关键词模糊搜索（标题、中文卡片标题、摘要、期刊、作者）
    - `sourceType`: `ALL` | `JOURNAL` | `PREPRINT`
    - `timeRange`: `7d` | `30d` | `90d` | `1y` | `all`
    - `sort`: `recommended` | `latest` | `popular`
    - `onlyBookmarked`: `true` | `false`
    - `seenIds`: 逗号分隔的已曝光文献 ID（下拉刷新“换一批”时优先展示未读推荐）
    - `refreshSeed`: 刷新随机种子，确保每次下拉换一批均有探索多样性
    - `page` / `pageSize`: 分页参数
- **`GET /api/papers/:id`**
  - 返回单篇文献详情及最多 4 篇同类延伸推荐文献。
- **`POST /api/papers/:id/interact`**（需登录）
  - Body: `{ type: "LIKE" | "BOOKMARK" | "DISMISS" }`
  - 幂等切换操作状态并实时回算统计数。

## 4. 行为埋点与分析统计
- **`POST /api/events/track`**
  - Body: `{ eventType, paperId?, requestId?, sessionAnonId?, durationMs?, metadata? }`
  - 支持 `DETAIL_OPEN`、`DETAIL_DWELL`、`OPEN_ORIGIN`、`OPEN_PDF`、`COPY_CITATION`、`SEARCH`、`FEED_REFRESH` 等行为上报，并反哺 `RecommendationExposure` 正负样本标记。
- **`GET /api/analytics/summary`**（需登录或携带 `x-sync-token`）
  - 返回曝光样本总数、点击数、CTR、收藏转化率与平均详情页阅读时长。

## 5. 文献数据同步
- **`POST /api/papers/sync`**
  - 鉴权：携带环境变量对应的请求头 `x-sync-token`，或已登录测试用户。
  - Body: `{ perTagLimit?: number, tagSlugs?: string[] }`
  - 触发 Crossref / arXiv / OpenAlex 实时拉取与分类入库。
