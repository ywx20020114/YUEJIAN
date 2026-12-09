/**
 * 应用全局配置读取与校验模块。
 * 集中管理环境变量，避免业务层散落读取 process.env。
 */

export const appConfig = {
  appName: process.env.NEXT_PUBLIC_APP_NAME || "阅见 YueJian",
  contactEmail: process.env.APP_CONTACT_EMAIL || "dev@yuejian.local",
  authSecret:
    process.env.AUTH_SECRET ||
    "yuejian-fallback-dev-secret-do-not-use-in-production-32chars",
  syncAdminToken: process.env.SYNC_ADMIN_TOKEN || "",
  openAlexApiKey: process.env.OPENALEX_API_KEY || "",
  llm: {
    baseUrl: process.env.LLM_API_BASE_URL || "",
    apiKey: process.env.LLM_API_KEY || "",
    model: process.env.LLM_MODEL || "deepseek-chat",
  },
  smtp: {
    host: process.env.SMTP_HOST || "",
    port: Number(process.env.SMTP_PORT || "465"),
    secure: process.env.SMTP_SECURE !== "false",
    user: process.env.SMTP_USER || "",
    pass: process.env.SMTP_PASS || "",
    from: process.env.SMTP_FROM || process.env.SMTP_USER || "",
  },
  sessionCookieName: "yuejian_session",
  sessionMaxAgeSeconds: 60 * 60 * 24 * 14, // 14 天
} as const;
