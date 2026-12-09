import { NextRequest } from "next/server";
import { errorResponse, okResponse } from "@/lib/api-response";
import { getSessionFromCookies } from "@/lib/security";
import { WeightedRecommendationEngine } from "@/services/recommendation.service";
import { BackgroundSyncScheduler } from "@/services/scheduler.service";
import type { FeedSortMode, PaperSourceType, TimeRangeFilter } from "@/types/domain";

export const dynamic = "force-dynamic";

/**
 * GET /api/papers
 * 文献推荐信息流与多维筛选接口。
 *
 * 支持查询参数：
 * - tags: 逗号分隔的标签 slug，如 `opv,oled`
 * - search: 关键词检索（匹配标题、摘要、期刊、作者）
 * - sourceType: ALL | JOURNAL | PREPRINT
 * - timeRange: 7d | 30d | 90d | 1y | all
 * - sort: recommended | latest | popular
 * - onlyBookmarked: "true" 时仅返回当前用户收藏
 * - seenIds: 逗号分隔的已曝光文献 ID，用于下拉刷新“换一批”优先出未读推荐
 * - refreshSeed: 刷新种子，保证推荐流每次下拉换一批具有探索多样性
 * - page / pageSize: 分页控制
 */
export async function GET(req: NextRequest) {
  try {
    // 无感触发后台新鲜度巡检，过期则异步拉取最新文献，不阻塞当前请求
    BackgroundSyncScheduler.triggerIfStale();

    const session = await getSessionFromCookies();
    const { searchParams } = new URL(req.url);

    const tagsParam = searchParams.get("tags");
    const tagSlugs = tagsParam
      ? tagsParam
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
      : undefined;

    const seenParam = searchParams.get("seenIds");
    const seenIds = seenParam
      ? seenParam
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 80)
      : undefined;

    const refreshSeed = searchParams.get("refreshSeed") || undefined;
    const search = searchParams.get("search") || undefined;
    const sourceType = (searchParams.get("sourceType") || "ALL") as
      | PaperSourceType
      | "ALL";
    const timeRange = (searchParams.get("timeRange") || "all") as TimeRangeFilter;
    const sort = (searchParams.get("sort") || "recommended") as FeedSortMode;
    const onlyBookmarked = searchParams.get("onlyBookmarked") === "true";
    const page = Number(searchParams.get("page") || "1");
    const pageSize = Number(searchParams.get("pageSize") || "10");

    const engine = new WeightedRecommendationEngine();
    const result = await engine.getFeed({
      userId: session?.userId,
      tagSlugs,
      search,
      sourceType,
      timeRange,
      sort,
      onlyBookmarked,
      seenIds,
      refreshSeed,
      page: Number.isFinite(page) ? page : 1,
      pageSize: Number.isFinite(pageSize) ? pageSize : 10,
    });

    return okResponse(result);
  } catch (err) {
    return errorResponse(err);
  }
}
