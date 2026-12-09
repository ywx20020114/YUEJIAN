import { AppShell } from "@/components/AppShell";
import { prisma } from "@/lib/prisma";
import { getSessionFromCookies } from "@/lib/security";
import { WeightedRecommendationEngine } from "@/services/recommendation.service";
import { BackgroundSyncScheduler } from "@/services/scheduler.service";
import { UserService } from "@/services/user.service";

export const dynamic = "force-dynamic";

/**
 * 应用首页（服务端渲染 SSR 首屏直出）。
 * 首屏直接查询当前用户画像、领域标签与推荐文献流，减少移动端白屏等待；
 * 同时无感检查文献库新鲜度并在后台自动异步同步。
 */
export default async function HomePage() {
  BackgroundSyncScheduler.triggerIfStale();

  const session = await getSessionFromCookies();

  const userService = new UserService();
  const recommendationEngine = new WeightedRecommendationEngine();

  const [currentUser, rawTags, feedResult] = await Promise.all([
    session ? userService.getProfileById(session.userId) : Promise.resolve(null),
    prisma.interestTag.findMany({
      orderBy: [{ category: "asc" }, { sortOrder: "asc" }],
      include: { _count: { select: { papers: true } } },
    }),
    recommendationEngine.getFeed({
      userId: session?.userId,
      sort: "recommended",
      page: 1,
      pageSize: 10,
    }),
  ]);

  const initialTags = rawTags.map((t) => ({
    id: t.id,
    slug: t.slug,
    name: t.name,
    shortName: t.shortName,
    category: t.category,
    description: t.description,
    colorToken: t.colorToken,
    sortOrder: t.sortOrder,
    paperCount: t._count.papers,
  }));

  return (
    <AppShell
      initialTags={initialTags}
      initialPapers={feedResult.items}
      initialTotal={feedResult.total}
      initialRequestId={feedResult.requestId}
      initialUser={currentUser}
    />
  );
}
