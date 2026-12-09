import { prisma } from "@/lib/prisma";
import { IngestionService } from "@/services/ingestion.service";

/**
 * 后台自动文献同步调度器（无感自动更新）。
 *
 * 设计目标：
 * - 前台科研用户无需任何“手动抓取”操作，系统在后台自动维持文献库新鲜度；
 * - 采用进程内单飞锁（in-flight lock）+ 数据库 SyncLog 冷却窗口（默认 6 小时），
 *   避免并发请求重复触发外部学术 API；
 * - 同时支持：
 *   1. 容器/常驻 Node 服务启动后通过 instrumentation 定时后台巡检；
 *   2. 无服务器/冷启动场景下由信息流访问异步唤醒（不阻塞首屏渲染）。
 */

const SYNC_COOLDOWN_MS = 6 * 60 * 60 * 1000; // 6 小时自动同步周期

const globalForScheduler = globalThis as unknown as {
  __yuejianSyncPromise?: Promise<void> | null;
  __yuejianBackfillPromise?: Promise<void> | null;
  __yuejianSchedulerStarted?: boolean;
};

export class BackgroundSyncScheduler {
  /**
   * 异步检查是否需要后台同步；若超过冷却时间则静默启动后台抓取，立即返回不阻塞调用方。
   * 同时自动检查存量文献是否需要补全完整中文标题。
   */
  public static triggerIfStale(cooldownMs = SYNC_COOLDOWN_MS): void {
    // 首次请求到达时自动挂载后台周期巡检定时器（跳过测试环境）
    if (process.env.NODE_ENV !== "test") {
      BackgroundSyncScheduler.startPeriodicLoop();
      BackgroundSyncScheduler.triggerTitleBackfillIfNeeded();
    }

    if (globalForScheduler.__yuejianSyncPromise) {
      return;
    }

    // 异步执行，绝不阻塞当前 HTTP / SSR 响应
    void BackgroundSyncScheduler.runCheckAndSync(cooldownMs).catch((err) => {
      console.warn("[BackgroundSync] 后台巡检异常:", err);
    });
  }

  private static triggerTitleBackfillIfNeeded(): void {
    if (globalForScheduler.__yuejianBackfillPromise) return;

    globalForScheduler.__yuejianBackfillPromise = (async () => {
      try {
        const ingestion = new IngestionService();
        await ingestion.backfillChineseTitles(150);
      } catch (err) {
        console.warn("[BackgroundSync] 中文标题回填异常:", err);
      } finally {
        globalForScheduler.__yuejianBackfillPromise = null;
      }
    })();
  }

  /**
   * 校验最近同步时间并在过期时执行一次自动抓取（单飞互斥，方便单元测试）。
   */
  public static async runCheckAndSync(
    cooldownMs = SYNC_COOLDOWN_MS,
    syncExecutor?: () => Promise<void>
  ): Promise<boolean> {
    if (globalForScheduler.__yuejianSyncPromise) {
      return false;
    }

    const lastSuccessOrPartial = await prisma.syncLog.findFirst({
      where: { status: { in: ["SUCCESS", "PARTIAL"] } },
      orderBy: { createdAt: "desc" },
    });

    if (lastSuccessOrPartial) {
      const elapsed = Date.now() - lastSuccessOrPartial.createdAt.getTime();
      if (elapsed < cooldownMs) {
        return false;
      }
    }

    const task = (async () => {
      try {
        if (syncExecutor) {
          await syncExecutor();
        } else {
          const ingestion = new IngestionService();
          await ingestion.syncLatestOrganicSemiconductorPapers({ perTagLimit: 4 });
        }
      } finally {
        globalForScheduler.__yuejianSyncPromise = null;
      }
    })();

    globalForScheduler.__yuejianSyncPromise = task;
    await task;
    return true;
  }

  /**
   * 启动常驻后台周期巡检定时器（由 Next.js instrumentation 在服务端启动时调用）。
   */
  public static startPeriodicLoop(): void {
    if (globalForScheduler.__yuejianSchedulerStarted) {
      return;
    }
    globalForScheduler.__yuejianSchedulerStarted = true;

    // 服务启动 15 秒后执行首次静默新鲜度检查，随后每 6 小时自动巡检一次
    const initialTimer = setTimeout(() => {
      BackgroundSyncScheduler.triggerIfStale();
    }, 15_000);
    initialTimer.unref?.();

    const intervalTimer = setInterval(() => {
      BackgroundSyncScheduler.triggerIfStale();
    }, SYNC_COOLDOWN_MS);
    intervalTimer.unref?.();
  }
}
