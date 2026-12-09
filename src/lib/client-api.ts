import type {
  BehaviorEventType,
  FeedSortMode,
  InterestTagDTO,
  InteractionType,
  PaperCardDTO,
  PaperFeedResult,
  PaperSourceType,
  TimeRangeFilter,
  UserProfileDTO,
} from "@/types/domain";

/**
 * 获取或生成匿名访客会话 ID（未登录浏览时也可留存阅读与点击链路）。
 */
export function getAnonSessionId(): string {
  if (typeof window === "undefined") return "";
  const key = "yuejian_anon_sid";
  let existing = window.localStorage.getItem(key);
  if (!existing) {
    existing = `anon_${Math.random().toString(36).slice(2, 12)}_${Date.now().toString(36)}`;
    window.localStorage.setItem(key, existing);
  }
  return existing;
}

/**
 * 前端强类型 REST API 客户端。
 */

interface ApiEnvelope<T> {
  ok: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
  };
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
  });
  const json = (await res.json()) as ApiEnvelope<T>;
  if (!res.ok || !json.ok || json.data === undefined) {
    throw new Error(json.error?.message || `请求失败 (${res.status})`);
  }
  return json.data;
}

export const clientApi = {
  getMe: () => requestJson<{ user: UserProfileDTO | null }>("/api/auth/me"),

  login: (payload: { email: string; password: string }) =>
    requestJson<{ user: UserProfileDTO }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  sendRegisterCode: (email: string) =>
    requestJson<{
      cooldownSeconds: number;
      expiresInMinutes: number;
      devModeCode?: string;
    }>("/api/auth/send-code", {
      method: "POST",
      body: JSON.stringify({ email }),
    }),

  register: (payload: {
    email: string;
    code: string;
    password: string;
    displayName: string;
    affiliation?: string;
  }) =>
    requestJson<{ user: UserProfileDTO }>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  logout: () =>
    requestJson<{ loggedOut: boolean }>("/api/auth/logout", {
      method: "POST",
    }),

  getTags: () =>
    requestJson<{ tags: Array<InterestTagDTO & { paperCount: number }> }>("/api/tags"),

  updateInterests: (tagSlugs: string[]) =>
    requestJson<{ user: UserProfileDTO }>("/api/user/interests", {
      method: "PUT",
      body: JSON.stringify({ tagSlugs }),
    }),

  getPapers: (params: {
    tags?: string[];
    search?: string;
    sourceType?: PaperSourceType | "ALL";
    timeRange?: TimeRangeFilter;
    sort?: FeedSortMode;
    onlyBookmarked?: boolean;
    seenIds?: string[];
    refreshSeed?: string;
    page?: number;
    pageSize?: number;
  }) => {
    const qs = new URLSearchParams();
    if (params.tags?.length) qs.set("tags", params.tags.join(","));
    if (params.search) qs.set("search", params.search);
    if (params.sourceType && params.sourceType !== "ALL") {
      qs.set("sourceType", params.sourceType);
    }
    if (params.timeRange && params.timeRange !== "all") {
      qs.set("timeRange", params.timeRange);
    }
    if (params.sort) qs.set("sort", params.sort);
    if (params.onlyBookmarked) qs.set("onlyBookmarked", "true");
    if (params.seenIds?.length) qs.set("seenIds", params.seenIds.join(","));
    if (params.refreshSeed) qs.set("refreshSeed", params.refreshSeed);
    if (params.page) qs.set("page", String(params.page));
    if (params.pageSize) qs.set("pageSize", String(params.pageSize));
    return requestJson<PaperFeedResult>(`/api/papers?${qs.toString()}`);
  },

  getPaperDetail: (id: string) =>
    requestJson<{ paper: PaperCardDTO; related: PaperCardDTO[] }>(`/api/papers/${id}`),

  interactPaper: (id: string, type: InteractionType, requestId?: string) =>
    requestJson<{
      paperId: string;
      type: InteractionType;
      active: boolean;
      likeCount: number;
      bookmarkCount: number;
    }>(`/api/papers/${id}/interact`, {
      method: "POST",
      body: JSON.stringify({
        type,
        requestId,
        sessionAnonId: getAnonSessionId(),
      }),
    }),

  trackEvent: (payload: {
    eventType: BehaviorEventType;
    paperId?: string;
    requestId?: string;
    durationMs?: number;
    metadata?: Record<string, unknown>;
  }) => {
    if (typeof window === "undefined") return;
    const body = JSON.stringify({
      ...payload,
      sessionAnonId: getAnonSessionId(),
    });
    if (navigator.sendBeacon) {
      const blob = new Blob([body], { type: "application/json" });
      if (navigator.sendBeacon("/api/events/track", blob)) {
        return;
      }
    }
    void fetch("/api/events/track", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true,
    }).catch(() => undefined);
  },
};
