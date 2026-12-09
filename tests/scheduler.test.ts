import { describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/prisma";
import { BackgroundSyncScheduler } from "@/services/scheduler.service";

describe("BackgroundSyncScheduler", () => {
  it("处于同步冷却窗口内时不应重复触发后台抓取", async () => {
    const spy = vi.spyOn(prisma.syncLog, "findFirst").mockResolvedValue({
      id: "log_1",
      provider: "arxiv",
      query: "test",
      fetchedCount: 10,
      upsertedCount: 10,
      status: "SUCCESS",
      errorMessage: null,
      durationMs: 100,
      createdAt: new Date(Date.now() - 10 * 60 * 1000), // 10 分钟前刚刚同步过
    });

    const executor = vi.fn(async () => undefined);
    const triggered = await BackgroundSyncScheduler.runCheckAndSync(
      6 * 60 * 60 * 1000,
      executor
    );

    expect(triggered).toBe(false);
    expect(executor).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it("超过冷却窗口时应自动触发一次后台同步", async () => {
    const spy = vi.spyOn(prisma.syncLog, "findFirst").mockResolvedValue({
      id: "log_old",
      provider: "arxiv",
      query: "test",
      fetchedCount: 10,
      upsertedCount: 10,
      status: "SUCCESS",
      errorMessage: null,
      durationMs: 100,
      createdAt: new Date(Date.now() - 8 * 60 * 60 * 1000), // 8 小时前
    });

    const executor = vi.fn(async () => undefined);
    const triggered = await BackgroundSyncScheduler.runCheckAndSync(
      6 * 60 * 60 * 1000,
      executor
    );

    expect(triggered).toBe(true);
    expect(executor).toHaveBeenCalledTimes(1);
    spy.mockRestore();
  });
});
