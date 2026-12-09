import { z } from "zod";
import { errorResponse, okResponse } from "@/lib/api-response";
import { getSessionFromCookies } from "@/lib/security";
import { TelemetryService } from "@/services/telemetry.service";

export const dynamic = "force-dynamic";

const trackEventSchema = z.object({
  eventType: z.enum([
    "DETAIL_OPEN",
    "DETAIL_DWELL",
    "OPEN_ORIGIN",
    "OPEN_PDF",
    "COPY_CITATION",
    "LIKE",
    "BOOKMARK",
    "DISMISS",
    "SEARCH",
    "FEED_REFRESH",
    "FILTER_CHANGE",
  ]),
  paperId: z.string().min(1).optional(),
  requestId: z.string().min(1).optional(),
  sessionAnonId: z.string().max(64).optional(),
  durationMs: z.number().int().min(0).max(3_600_000).optional(),
  metadata: z.record(z.unknown()).optional(),
});

/**
 * POST /api/events/track
 * 接收前端用户行为埋点（支持普通 fetch 与 navigator.sendBeacon 页面退出上报）。
 */
export async function POST(req: Request) {
  try {
    const session = await getSessionFromCookies();
    const rawText = await req.text();
    const body = rawText ? JSON.parse(rawText) : {};
    const parsed = trackEventSchema.parse(body);

    await TelemetryService.trackBehavior({
      userId: session?.userId,
      sessionAnonId: parsed.sessionAnonId,
      paperId: parsed.paperId,
      requestId: parsed.requestId,
      eventType: parsed.eventType,
      durationMs: parsed.durationMs,
      metadata: parsed.metadata,
    });

    return okResponse({ recorded: true });
  } catch (err) {
    return errorResponse(err);
  }
}
