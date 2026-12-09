import { z } from "zod";
import { AppError, errorResponse, okResponse } from "@/lib/api-response";
import { appConfig } from "@/lib/config";
import { getSessionFromCookies } from "@/lib/security";
import { IngestionService } from "@/services/ingestion.service";

const syncRequestSchema = z
  .object({
    perTagLimit: z.number().int().min(1).max(10).optional(),
    tagSlugs: z.array(z.string()).optional(),
  })
  .optional();

/**
 * POST /api/papers/sync
 * 触发从 arXiv / Crossref / OpenAlex 拉取最新有机半导体文献。
 *
 * 鉴权策略：
 * - 支持携带 Header `x-sync-token`（用于 GitHub Actions / 服务器 Cron 定时调用）；
 * - 或者由管理员/测试期登录用户手动触发。
 */
export async function POST(req: Request) {
  try {
    const tokenHeader = req.headers.get("x-sync-token");
    const session = await getSessionFromCookies();

    const validCronToken =
      Boolean(appConfig.syncAdminToken) && tokenHeader === appConfig.syncAdminToken;

    if (!validCronToken && !session) {
      throw new AppError("需要登录或提供有效同步令牌才能拉取实时文献", 401, "UNAUTHORIZED");
    }

    let payload: { perTagLimit?: number; tagSlugs?: string[] } | undefined;
    try {
      const rawText = await req.text();
      if (rawText) {
        payload = syncRequestSchema.parse(JSON.parse(rawText));
      }
    } catch {
      payload = undefined;
    }

    const ingestion = new IngestionService();
    const summary = await ingestion.syncLatestOrganicSemiconductorPapers({
      perTagLimit: payload?.perTagLimit ?? 2,
      tagSlugs: payload?.tagSlugs,
    });

    return okResponse(summary);
  } catch (err) {
    return errorResponse(err);
  }
}
