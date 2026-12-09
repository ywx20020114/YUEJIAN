"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  Bookmark,
  Flame,
  Loader2,
  LogOut,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Tags,
  User as UserIcon,
  X,
} from "lucide-react";
import { AuthModal } from "@/components/AuthModal";
import { FilterDrawer } from "@/components/FilterDrawer";
import { InterestOnboardingModal } from "@/components/InterestOnboardingModal";
import { PaperCard } from "@/components/PaperCard";
import { PaperDetailSheet } from "@/components/PaperDetailSheet";
import { SplashScreen } from "@/components/SplashScreen";
import { clientApi } from "@/lib/client-api";
import type {
  FeedSortMode,
  InterestTagDTO,
  InteractionType,
  PaperCardDTO,
  PaperSourceType,
  TimeRangeFilter,
  UserProfileDTO,
} from "@/types/domain";

type NavTab = "feed" | "saved" | "profile";

interface AppShellProps {
  initialTags: Array<InterestTagDTO & { paperCount: number }>;
  initialPapers: PaperCardDTO[];
  initialTotal: number;
  initialRequestId?: string;
  initialUser: UserProfileDTO | null;
}

/**
 * 阅见 (YueJian) 移动优先 PWA 主交互壳层。
 * 整合小红书式双列瀑布流信息流、顶部标签频道栏、多维筛选抽屉与底部 App 导航栏。
 */
export const AppShell: React.FC<AppShellProps> = ({
  initialTags,
  initialPapers,
  initialTotal,
  initialRequestId,
  initialUser,
}) => {
  const [user, setUser] = useState<UserProfileDTO | null>(initialUser);
  const [allTags] = useState(initialTags);
  const [activeTab, setActiveTab] = useState<NavTab>("feed");

  // 筛选与信息流状态
  const [papers, setPapers] = useState<PaperCardDTO[]>(initialPapers);
  const [total, setTotal] = useState(initialTotal);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(initialPapers.length < initialTotal);
  const [loadingFeed, setLoadingFeed] = useState(false);

  const [activeChannel, setActiveChannel] = useState<string>("recommended");
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [searchInput, setSearchInput] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [sort, setSort] = useState<FeedSortMode>("recommended");
  const [timeRange, setTimeRange] = useState<TimeRangeFilter>("all");
  const [sourceType, setSourceType] = useState<PaperSourceType | "ALL">("ALL");

  // 弹窗与反馈状态
  const [selectedPaper, setSelectedPaper] = useState<PaperCardDTO | null>(null);
  const [filterOpen, setFilterOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [interestModalOpen, setInterestModalOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [pullDistance, setPullDistance] = useState(0);
  const [toast, setToast] = useState<string | null>(null);

  // 推荐流换一批与无限滚动状态（参考小红书/抖音推荐流机制）
  const [feedRequestId, setFeedRequestId] = useState<string | undefined>(
    initialRequestId
  );
  const seenIdsRef = useRef<string[]>(initialPapers.map((p) => p.id));
  const refreshSeedRef = useRef<string>("");
  const touchStartYRef = useRef<number | null>(null);
  const loadMoreSentinelRef = useRef<HTMLDivElement | null>(null);
  const PULL_THRESHOLD = 56;

  const showToast = useCallback((message: string) => {
    setToast(message);
    setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 3200);
  }, []);

  // 顶栏频道栏优先展示用户自选兴趣，未登录则展示全部领域标签
  const channelTags = useMemo(() => {
    if (user && user.interests.length > 0) {
      return user.interests;
    }
    return allTags;
  }, [user, allTags]);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (selectedTags.length > 0) count += 1;
    if (timeRange !== "all") count += 1;
    if (sourceType !== "ALL") count += 1;
    if (sort !== "recommended") count += 1;
    return count;
  }, [selectedTags, timeRange, sourceType, sort]);

  const fetchFeed = useCallback(
    async (opts?: {
      page?: number;
      append?: boolean;
      seenIds?: string[];
      refreshSeed?: string;
    }) => {
      const targetPage = opts?.page ?? 1;
      setLoadingFeed(true);
      try {
        // 决定当前请求的标签条件
        let effectiveTags: string[] | undefined = undefined;
        if (selectedTags.length > 0) {
          effectiveTags = selectedTags;
        } else if (activeChannel !== "recommended" && activeChannel !== "all") {
          effectiveTags = [activeChannel];
        }

        const res = await clientApi.getPapers({
          tags: effectiveTags,
          search: searchQuery || undefined,
          sourceType,
          timeRange,
          sort: activeChannel === "all" && sort === "recommended" ? "latest" : sort,
          onlyBookmarked: activeTab === "saved",
          seenIds: opts?.seenIds,
          refreshSeed: opts?.refreshSeed ?? (refreshSeedRef.current || undefined),
          page: targetPage,
          pageSize: 10,
        });

        setPapers((prev) => (opts?.append ? [...prev, ...res.items] : res.items));
        setTotal(res.total);
        setPage(res.page);
        setHasMore(res.hasMore);
        if (res.requestId) {
          setFeedRequestId(res.requestId);
        }

        // 记录已曝光文献 ID，供后续下拉刷新“换一批”优先推荐未读内容
        const mergedSeen = new Set([
          ...seenIdsRef.current,
          ...res.items.map((item) => item.id),
        ]);
        const seenArr = Array.from(mergedSeen);
        // 若曝光记录接近池子上限，平滑保留最近一批，实现可持续循环刷出
        if (res.total > 0 && seenArr.length >= Math.max(res.total - 4, 20)) {
          seenIdsRef.current = res.items.map((item) => item.id);
        } else {
          seenIdsRef.current = seenArr.slice(-60);
        }

        return res;
      } catch (err) {
        showToast(err instanceof Error ? err.message : "加载文献流失败");
        return null;
      } finally {
        setLoadingFeed(false);
      }
    },
    [
      selectedTags,
      activeChannel,
      searchQuery,
      sourceType,
      timeRange,
      sort,
      activeTab,
      showToast,
    ]
  );

  // 当筛选条件或当前 Tab 发生变化时刷新数据
  const [initialized, setInitialized] = useState(false);
  useEffect(() => {
    if (!initialized) {
      setInitialized(true);
      return;
    }
    if (activeTab === "profile") return;
    if (activeTab === "saved" && !user) {
      setPapers([]);
      setTotal(0);
      setHasMore(false);
      return;
    }
    fetchFeed({ page: 1, append: false });
  }, [
    initialized,
    activeTab,
    activeChannel,
    selectedTags,
    searchQuery,
    sort,
    timeRange,
    sourceType,
    user,
    fetchFeed,
  ]);

  const handleToggleFilterTag = (slug: string) => {
    setSelectedTags((prev) =>
      prev.includes(slug) ? prev.filter((s) => s !== slug) : [...prev, slug]
    );
  };

  const handleResetFilters = () => {
    setSelectedTags([]);
    setSort("recommended");
    setTimeRange("all");
    setSourceType("ALL");
    setSearchInput("");
    setSearchQuery("");
    setActiveChannel("recommended");
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchInput.trim();
    setSearchQuery(q);
    if (q) {
      clientApi.trackEvent({
        eventType: "SEARCH",
        metadata: { query: q },
      });
    }
  };

  const handleInteract = async (paperId: string, type: InteractionType) => {
    if (!user) {
      showToast("登录后即可收藏和定制你的偏好推荐");
      setAuthOpen(true);
      return;
    }

    try {
      const res = await clientApi.interactPaper(paperId, type, feedRequestId);

      setPapers((prev) => {
        if (type === "DISMISS" && res.active) {
          return prev.filter((p) => p.id !== paperId);
        }
        return prev.map((p) => {
          if (p.id !== paperId) return p;
          return {
            ...p,
            likeCount: res.likeCount,
            bookmarkCount: res.bookmarkCount,
            userState: {
              ...p.userState,
              liked: type === "LIKE" ? res.active : p.userState.liked,
              bookmarked: type === "BOOKMARK" ? res.active : p.userState.bookmarked,
              dismissed: type === "DISMISS" ? res.active : p.userState.dismissed,
            },
          };
        });
      });

      setSelectedPaper((prev) => {
        if (!prev || prev.id !== paperId) return prev;
        return {
          ...prev,
          likeCount: res.likeCount,
          bookmarkCount: res.bookmarkCount,
          userState: {
            ...prev.userState,
            liked: type === "LIKE" ? res.active : prev.userState.liked,
            bookmarked: type === "BOOKMARK" ? res.active : prev.userState.bookmarked,
          },
        };
      });

      if (type === "BOOKMARK") {
        showToast(res.active ? "已加入你的精读收藏夹" : "已取消收藏");
      } else if (type === "DISMISS" && res.active) {
        showToast("已为你减少类似推荐");
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : "操作失败");
    }
  };

  /**
   * 主流推荐流“换一批”刷新：记录当前已看文献，生成新种子重排并滚动回顶部。
   */
  const handleRefreshBatch = useCallback(async () => {
    if (refreshing || loadingFeed) return;
    setRefreshing(true);

    const currentSeen = Array.from(
      new Set([...seenIdsRef.current, ...papers.map((p) => p.id)])
    );
    seenIdsRef.current = currentSeen.slice(-60);

    const nextSeed = String(Date.now());
    refreshSeedRef.current = nextSeed;
    clientApi.trackEvent({
      eventType: "FEED_REFRESH",
      requestId: feedRequestId,
      metadata: { channel: activeChannel, seenCount: seenIdsRef.current.length },
    });

    const res = await fetchFeed({
      page: 1,
      append: false,
      seenIds: seenIdsRef.current,
      refreshSeed: nextSeed,
    });

    setRefreshing(false);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
    if (res && res.items.length > 0) {
      showToast(`为你更新了 ${res.items.length} 篇推荐论文`);
    }
  }, [refreshing, loadingFeed, papers, feedRequestId, activeChannel, fetchFeed, showToast]);

  // 触屏下拉手势处理（参考小红书顶部下拉刷新交互）
  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (activeTab !== "feed") return;
    if (window.scrollY <= 2 && e.touches.length === 1) {
      touchStartYRef.current = e.touches[0].clientY;
    } else {
      touchStartYRef.current = null;
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (touchStartYRef.current === null || refreshing) return;
    const delta = e.touches[0].clientY - touchStartYRef.current;
    if (delta > 0 && window.scrollY <= 2) {
      // 阻尼弹性拉伸，最高 84px
      setPullDistance(Math.min(84, Math.round(delta * 0.45)));
    } else {
      setPullDistance(0);
    }
  };

  const handleTouchEnd = () => {
    if (touchStartYRef.current === null) return;
    touchStartYRef.current = null;
    if (pullDistance >= PULL_THRESHOLD) {
      setPullDistance(0);
      void handleRefreshBatch();
    } else {
      setPullDistance(0);
    }
  };

  // 底部哨兵自动触发无限滚动加载更多
  useEffect(() => {
    const sentinel = loadMoreSentinelRef.current;
    if (!sentinel || !hasMore || activeTab === "profile") return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && !loadingFeed && !refreshing) {
          void fetchFeed({ page: page + 1, append: true });
        }
      },
      { rootMargin: "220px" }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, loadingFeed, refreshing, page, activeTab, fetchFeed]);

  const handleLogout = async () => {
    await clientApi.logout();
    setUser(null);
    setActiveChannel("recommended");
    showToast("已退出登录");
  };

  // 按卡片视觉高度权重（期刊分级 + 标题长度）动态分配左右两列，保证大小卡片混排时瀑布流均衡
  const [leftColumn, rightColumn] = useMemo(() => {
    const left: PaperCardDTO[] = [];
    const right: PaperCardDTO[] = [];
    let leftWeight = 0;
    let rightWeight = 0;

    const tierWeight: Record<string, number> = {
      S: 196,
      A: 158,
      B: 126,
      C: 94,
      PREPRINT: 94,
    };

    for (const p of papers) {
      const estimatedHeight =
        (tierWeight[p.venueTier || "C"] ?? 100) +
        Math.ceil((p.cardHeadline?.length || 20) / 14) * 20;

      if (leftWeight <= rightWeight) {
        left.push(p);
        leftWeight += estimatedHeight;
      } else {
        right.push(p);
        rightWeight += estimatedHeight;
      }
    }
    return [left, right];
  }, [papers]);

  return (
    <>
      <SplashScreen />
      <div
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        className="mx-auto flex min-h-screen max-w-3xl flex-col bg-surface-canvas pb-20"
      >
      {/* 顶部吸顶 App 导航栏 */}
      <header className="pt-safe sticky top-0 z-30 border-b border-slate-100 bg-white/95 backdrop-blur-md">
        <div className="flex items-center justify-between gap-2.5 px-3.5 py-2.5">
          {/* 品牌徽标 */}
          <button
            type="button"
            onClick={() => {
              setActiveTab("feed");
              setActiveChannel("recommended");
            }}
            className="flex shrink-0 items-center gap-1.5"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/icons/icon-64.png"
              alt="阅见 YueJian"
              className="h-7 w-7 rounded-xl object-cover shadow-sm"
            />
            <div className="text-left leading-none">
              <p className="text-sm font-extrabold tracking-tight text-slate-900">
                阅见
              </p>
              <p className="text-[10px] font-medium text-slate-400">有机半导体</p>
            </div>
          </button>

          {/* 胶囊搜索框 */}
          <form onSubmit={handleSearchSubmit} className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => {
                setSearchInput(e.target.value);
                if (!e.target.value.trim() && searchQuery) {
                  setSearchQuery("");
                }
              }}
              placeholder="搜材料体系 / 指标 / 期刊..."
              className="w-full rounded-full bg-surface-subtle py-1.5 pl-8 pr-7 text-xs text-slate-800 outline-none ring-1 ring-transparent transition focus:bg-white focus:ring-slate-200"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput("");
                  setSearchQuery("");
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </form>

          {/* 筛选抽屉按钮 */}
          <button
            type="button"
            onClick={() => setFilterOpen(true)}
            className={`relative flex h-8 shrink-0 items-center gap-1 rounded-full px-2.5 text-xs font-medium transition ${
              activeFilterCount > 0
                ? "bg-brand-50 text-brand-600"
                : "bg-surface-subtle text-slate-600 hover:bg-slate-200/70"
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">筛选</span>
            {activeFilterCount > 0 && (
              <span className="flex h-4 w-4 items-center justify-center rounded-full bg-brand-500 text-[10px] font-bold text-white">
                {activeFilterCount}
              </span>
            )}
          </button>

          {/* 用户头像/登录入口 */}
          <button
            type="button"
            onClick={() => (user ? setActiveTab("profile") : setAuthOpen(true))}
            className="flex h-8 shrink-0 items-center gap-1 rounded-full bg-slate-900 px-2.5 text-xs font-medium text-white transition hover:bg-slate-800"
          >
            {user ? (
              <span className="max-w-[56px] truncate">{user.displayName}</span>
            ) : (
              <span>登录</span>
            )}
          </button>
        </div>

        {/* 兴趣标签横向频道栏（仅在发现页显示） */}
        {activeTab === "feed" && (
          <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto px-3.5 pb-2.5 pt-0.5">
            <button
              type="button"
              onClick={() => {
                setActiveChannel("recommended");
                setSelectedTags([]);
              }}
              className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition ${
                activeChannel === "recommended" && selectedTags.length === 0
                  ? "bg-slate-900 text-white"
                  : "bg-surface-subtle text-slate-600 hover:bg-slate-200/70"
              }`}
            >
              为你推荐
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveChannel("all");
                setSelectedTags([]);
              }}
              className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium transition ${
                activeChannel === "all" && selectedTags.length === 0
                  ? "bg-slate-900 text-white"
                  : "bg-surface-subtle text-slate-600 hover:bg-slate-200/70"
              }`}
            >
              全部最新
            </button>

            {channelTags.map((tag) => {
              const isActive =
                activeChannel === tag.slug && selectedTags.length === 0;
              return (
                <button
                  key={tag.slug}
                  type="button"
                  onClick={() => {
                    setActiveChannel(tag.slug);
                    setSelectedTags([]);
                  }}
                  className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium transition ${
                    isActive
                      ? "bg-brand-500 text-white"
                      : "bg-surface-subtle text-slate-600 hover:bg-slate-200/70"
                  }`}
                >
                  {tag.shortName}
                </button>
              );
            })}

            {user && (
              <button
                type="button"
                onClick={() => setInterestModalOpen(true)}
                className="inline-flex shrink-0 items-center gap-1 rounded-full border border-dashed border-slate-300 px-2.5 py-1 text-[11px] text-slate-500 hover:border-slate-400 hover:text-slate-700"
              >
                <Tags className="h-3 w-3" />
                管理兴趣
              </button>
            )}
          </div>
        )}
      </header>

      {/* 主体内容区 */}
      <main className="flex-1 px-3 pt-3">
        {/* 手机端下拉刷新弹性指示条 */}
        {(pullDistance > 8 || refreshing) && activeTab === "feed" && (
            <div
              style={{ height: refreshing ? 44 : Math.max(28, pullDistance) }}
              className="mb-2 flex items-center justify-center gap-1.5 overflow-hidden text-xs font-medium text-slate-500 transition-all duration-150"
            >
              {refreshing ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-brand-500" />
                  <span>正在为你挑选新一批好论文...</span>
                </>
              ) : pullDistance >= PULL_THRESHOLD ? (
                <>
                  <Sparkles className="h-3.5 w-3.5 text-brand-500" />
                  <span className="text-brand-600">松手换一批推荐</span>
                </>
              ) : (
                <>
                  <ArrowDown className="h-3.5 w-3.5 text-slate-400" />
                  <span>下拉刷新推荐另一批</span>
                </>
              )}
            </div>
          )}

        {/* 1. 发现 / 文献库 / 收藏 瀑布流视图 */}
        {activeTab !== "profile" && (
          <>
            {/* 未登录引导条 */}
            {!user && activeTab === "feed" && (
              <div className="mb-3 flex items-center justify-between gap-3 rounded-2xl border border-rose-100 bg-gradient-to-r from-rose-50 to-white px-4 py-3">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900">
                    每天，阅见值得跟的论文
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    选择 OPV / OLED / OFET / OECT 等方向标签，定制你的科研前沿卡片流
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setAuthOpen(true)}
                  className="shrink-0 rounded-full bg-brand-500 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-brand-600"
                >
                  注册 / 登录
                </button>
              </div>
            )}

            {/* 极简推荐流状态与快捷“换一批”交互栏 */}
            {activeTab === "feed" && (
              <div className="mb-2.5 flex items-center justify-between px-1 text-[11px] text-slate-400">
                <span>
                  {activeFilterCount > 0 || searchQuery
                    ? `筛选命中 ${total} 篇 · 每天，阅见值得跟的论文`
                    : "每天，阅见值得跟的论文"}
                </span>
                <button
                  type="button"
                  disabled={refreshing}
                  onClick={() => void handleRefreshBatch()}
                  className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 shadow-sm transition hover:text-brand-500 disabled:opacity-60"
                >
                  <RefreshCw
                    className={`h-3 w-3 ${refreshing ? "animate-spin text-brand-500" : ""}`}
                  />
                  <span>换一批</span>
                </button>
              </div>
            )}

            {/* 收藏夹未登录提示 */}
            {activeTab === "saved" && !user ? (
              <div className="mt-12 flex flex-col items-center justify-center rounded-3xl bg-white px-6 py-12 text-center shadow-card">
                <Bookmark className="h-10 w-10 text-amber-400" />
                <h3 className="mt-3 text-base font-bold text-slate-900">
                  登录后查看你的文献收藏夹
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  随时收藏感兴趣的课题文献，支持跨设备同步查看
                </p>
                <button
                  type="button"
                  onClick={() => setAuthOpen(true)}
                  className="mt-4 rounded-full bg-brand-500 px-6 py-2 text-xs font-semibold text-white"
                >
                  立即登录 / 体验测试账号
                </button>
              </div>
            ) : loadingFeed && papers.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-20 text-slate-400">
                <Loader2 className="h-6 w-6 animate-spin text-brand-500" />
                <p className="mt-2 text-xs">正在为你匹配前沿文献...</p>
              </div>
            ) : papers.length === 0 ? (
              <div className="mt-10 flex flex-col items-center justify-center rounded-3xl bg-white px-6 py-12 text-center shadow-card">
                <Sparkles className="h-8 w-8 text-slate-300" />
                <p className="mt-3 text-sm font-semibold text-slate-700">
                  暂无符合当前条件的文献
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  可以尝试放宽筛选条件，或拉取最新实时文献
                </p>
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="mt-4 rounded-full bg-slate-900 px-5 py-2 text-xs font-medium text-white"
                >
                  重置全部筛选
                </button>
              </div>
            ) : (
              <>
                {/* 小红书标志性双列瀑布流（桌面宽屏自动 2~3 列居中美观排版） */}
                <div className="grid grid-cols-2 items-start gap-2.5 sm:gap-3.5">
                  <div>
                    {leftColumn.map((paper) => (
                      <PaperCard
                        key={paper.id}
                        paper={paper}
                        onSelect={setSelectedPaper}
                        onInteract={handleInteract}
                      />
                    ))}
                  </div>
                  <div>
                    {rightColumn.map((paper) => (
                      <PaperCard
                        key={paper.id}
                        paper={paper}
                        onSelect={setSelectedPaper}
                        onInteract={handleInteract}
                      />
                    ))}
                  </div>
                </div>

                {/* 无限滚动哨兵 & 换一批兜底 */}
                <div ref={loadMoreSentinelRef} className="mt-3 flex justify-center pb-4">
                  {hasMore ? (
                    <button
                      type="button"
                      disabled={loadingFeed}
                      onClick={() => fetchFeed({ page: page + 1, append: true })}
                      className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-5 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-60"
                    >
                      {loadingFeed && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      {loadingFeed ? "加载中..." : "上滑加载更多"}
                    </button>
                  ) : (
                    activeTab === "feed" && (
                      <button
                        type="button"
                        disabled={refreshing}
                        onClick={() => void handleRefreshBatch()}
                        className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-600 shadow-sm hover:border-brand-200 hover:text-brand-600"
                      >
                        <RefreshCw
                          className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
                        />
                        <span>到底了，点此换一批新推荐</span>
                      </button>
                    )
                  )}
                </div>
              </>
            )}
          </>
        )}

        {/* 2. 我的（个人中心 + 兴趣管理 + 实时文献抓取 + PWA 安装指引） */}
        {activeTab === "profile" && (
          <div className="space-y-3">
            <div className="rounded-3xl bg-white p-5 shadow-card">
              {user ? (
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-500 text-base font-bold text-white">
                        {user.displayName.charAt(0)}
                      </div>
                      <div>
                        <h3 className="text-base font-bold text-slate-900">
                          {user.displayName}
                        </h3>
                        <p className="text-xs text-slate-500">
                          {user.affiliation || user.email}
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 flex items-center gap-5 text-xs">
                      <div>
                        <span className="text-base font-bold text-slate-900">
                          {user.interests.length}
                        </span>
                        <span className="ml-1 text-slate-500">关注标签</span>
                      </div>
                      <div>
                        <span className="text-base font-bold text-slate-900">
                          {user.stats.bookmarksCount}
                        </span>
                        <span className="ml-1 text-slate-500">收藏文献</span>
                      </div>
                      <div>
                        <span className="text-base font-bold text-slate-900">
                          {user.stats.likesCount}
                        </span>
                        <span className="ml-1 text-slate-500">点赞</span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleLogout}
                    className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-200"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    退出
                  </button>
                </div>
              ) : (
                <div className="text-center py-4">
                  <p className="text-sm font-bold text-slate-900">
                    未登录科研账号
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    登录后可保存兴趣标签、收藏文献并同步实时数据源
                  </p>
                  <button
                    type="button"
                    onClick={() => setAuthOpen(true)}
                    className="mt-3 rounded-full bg-brand-500 px-6 py-2 text-xs font-semibold text-white"
                  >
                    登录 / 注册
                  </button>
                </div>
              )}
            </div>

            {/* 兴趣标签设置卡片 */}
            <div className="rounded-3xl bg-white p-5 shadow-card">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-slate-900">
                  我的研究兴趣标签
                </h4>
                <button
                  type="button"
                  onClick={() =>
                    user ? setInterestModalOpen(true) : setAuthOpen(true)
                  }
                  className="text-xs font-semibold text-brand-500"
                >
                  修改标签
                </button>
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {user && user.interests.length > 0 ? (
                  user.interests.map((tag) => (
                    <span
                      key={tag.slug}
                      className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700"
                    >
                      {tag.name}
                    </span>
                  ))
                ) : (
                  <p className="text-xs text-slate-400">
                    尚未选择兴趣标签，点击右上角即可定制
                  </p>
                )}
              </div>
            </div>

            {/* 类 App 安装（PWA 添加到主屏幕）指南 */}
            <div className="rounded-3xl border border-slate-200/70 bg-white p-5 shadow-card">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <Smartphone className="h-4 w-4 text-brand-500" />
                <span>免上架安装为手机桌面 App（PWA）</span>
              </div>
              <ul className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-slate-600">
                <li>
                  <strong>iPhone / iPad (Safari)：</strong>点击底部「分享」图标 → 选择「添加到主屏幕」，即可全屏无地址栏启动。
                </li>
                <li>
                  <strong>Android (Chrome / Edge / 夸克)：</strong>点击浏览器菜单 → 选择「安装应用 / 添加到桌面」。
                </li>
              </ul>
              <p className="mt-3 border-t border-slate-100 pt-2.5 text-center text-[11px] font-medium text-slate-400">
                阅见 YueJian · 每天，阅见值得跟的论文
              </p>
            </div>
          </div>
        )}
      </main>

      {/* 底部 App 导航栏（精简 3 Tab：发现 / 收藏夹 / 我的） */}
      <nav className="pb-safe fixed bottom-0 left-0 right-0 z-30 mx-auto max-w-3xl border-t border-slate-100 bg-white/95 shadow-nav backdrop-blur-md">
        <div className="grid grid-cols-3 px-4 pt-1.5">
          {[
            { id: "feed" as const, label: "发现", icon: Flame },
            { id: "saved" as const, label: "收藏夹", icon: Bookmark },
            { id: "profile" as const, label: "我的", icon: UserIcon },
          ].map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === "feed" && activeTab === "feed") {
                    void handleRefreshBatch();
                  } else {
                    setActiveTab(item.id);
                  }
                }}
                className={`flex flex-col items-center gap-0.5 py-1 text-[11px] transition ${
                  active
                    ? "font-bold text-brand-500"
                    : "font-medium text-slate-500 hover:text-slate-700"
                }`}
              >
                <Icon className={`h-5 w-5 ${active ? "stroke-[2.3]" : ""}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* 弹窗与抽屉 */}
      <PaperDetailSheet
        paper={selectedPaper}
        requestId={feedRequestId}
        onClose={() => setSelectedPaper(null)}
        onInteract={handleInteract}
        onSelectRelated={(rel) => setSelectedPaper(rel)}
      />

      <FilterDrawer
        open={filterOpen}
        onClose={() => setFilterOpen(false)}
        allTags={allTags}
        selectedTags={selectedTags}
        onToggleTag={handleToggleFilterTag}
        sort={sort}
        onChangeSort={setSort}
        timeRange={timeRange}
        onChangeTimeRange={setTimeRange}
        sourceType={sourceType}
        onChangeSourceType={setSourceType}
        onReset={handleResetFilters}
      />

      <AuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        onSuccess={(loggedUser, isNewOrPending) => {
          setUser(loggedUser);
          setActiveChannel("recommended");
          if (isNewOrPending) {
            setInterestModalOpen(true);
          }
          showToast(`欢迎回来，${loggedUser.displayName}`);
        }}
      />

      <InterestOnboardingModal
        open={interestModalOpen}
        allTags={allTags}
        initialSelectedSlugs={
          user?.interests.map((i) => i.slug) || ["opv", "ofet", "oled"]
        }
        canDismiss={Boolean(user?.onboardingCompleted)}
        onClose={() => setInterestModalOpen(false)}
        onSaved={(updatedUser) => {
          setUser(updatedUser);
          setActiveChannel("recommended");
          showToast("研究兴趣标签已更新，推荐流已刷新");
        }}
      />

      {/* 全局轻提示 Toast */}
      {toast && (
        <div className="fixed bottom-20 left-1/2 z-50 -translate-x-1/2 rounded-full bg-slate-900/90 px-4 py-2 text-xs font-medium text-white shadow-lg backdrop-blur-sm">
          {toast}
        </div>
      )}
      </div>
    </>
  );
};
