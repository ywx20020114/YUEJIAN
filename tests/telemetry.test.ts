import { describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/prisma";
import { TelemetryService } from "@/services/telemetry.service";

describe("TelemetryService", () => {
  it("应生成唯一的推荐批次 requestId", () => {
    const id1 = TelemetryService.generateRequestId();
    const id2 = TelemetryService.generateRequestId();
    expect(id1).toMatch(/^req_[a-f0-9]{20}$/);
    expect(id1).not.toBe(id2);
  });

  it("trackBehavior 记录 DETAIL_DWELL 时应写入日志并累加对应曝光停留时长", async () => {
    const createSpy = vi
      .spyOn(prisma.userBehaviorLog, "create")
      .mockResolvedValue({} as never);
    const updateSpy = vi
      .spyOn(prisma.recommendationExposure, "updateMany")
      .mockResolvedValue({ count: 1 });

    await TelemetryService.trackBehavior({
      userId: "u1",
      paperId: "p1",
      requestId: "req_abc",
      eventType: "DETAIL_DWELL",
      durationMs: 4800,
    });

    expect(createSpy).toHaveBeenCalledTimes(1);
    expect(updateSpy).toHaveBeenCalledWith({
      where: { requestId: "req_abc", paperId: "p1" },
      data: {
        clicked: true,
        dwellMs: { increment: 4800 },
      },
    });

    createSpy.mockRestore();
    updateSpy.mockRestore();
  });
});
