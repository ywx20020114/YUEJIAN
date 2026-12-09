import { AppError, errorResponse, okResponse } from "@/lib/api-response";
import { appConfig } from "@/lib/config";
import { getSessionFromCookies } from "@/lib/security";
import { TelemetryService } from "@/services/telemetry.service";

export const dynamic = "force-dynamic";

/**
 * GET /api/analytics/summary
 * 获取埋点汇总指标（曝光量、CTR、收藏转化率、平均详情页阅读时长）。
 * 需携带 `x-sync-token` 或已登录用户访问。
 */
export async function GET(req: Request) {
  try {
    const tokenHeader = req.headers.get("x-sync-token");
    const session = await getSessionFromCookies();
    const validToken =
      Boolean(appConfig.syncAdminToken) && tokenHeader === appConfig.syncAdminToken;

    if (!validToken && !session) {
      throw new AppError("需要登录或提供有效令牌查看埋点统计", 401, "UNAUTHORIZED");
    }

    const summary = await TelemetryService.getAnalyticsSummary();
    return okResponse(summary);
  } catch (err) {
    return errorResponse(err);
  }
}
