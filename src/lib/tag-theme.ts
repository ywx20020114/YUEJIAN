/**
 * 兴趣标签视觉色系与卡片顶部微质感渐变配置。
 * 设计原则：保持小红书卡片的信息呼吸感与视觉分区，同时维持科研产品的克制与专业感。
 */

export interface TagThemeStyle {
  badgeBg: string;
  badgeText: string;
  pillActive: string;
  cardAccentGradient: string;
  accentDot: string;
}

const THEME_MAP: Record<string, TagThemeStyle> = {
  amber: {
    badgeBg: "bg-amber-50",
    badgeText: "text-amber-700",
    pillActive: "bg-amber-500 text-white border-amber-500",
    cardAccentGradient: "from-amber-50/90 via-orange-50/40 to-white",
    accentDot: "bg-amber-500",
  },
  rose: {
    badgeBg: "bg-rose-50",
    badgeText: "text-rose-700",
    pillActive: "bg-rose-500 text-white border-rose-500",
    cardAccentGradient: "from-rose-50/90 via-pink-50/40 to-white",
    accentDot: "bg-rose-500",
  },
  indigo: {
    badgeBg: "bg-indigo-50",
    badgeText: "text-indigo-700",
    pillActive: "bg-indigo-600 text-white border-indigo-600",
    cardAccentGradient: "from-indigo-50/90 via-slate-50/40 to-white",
    accentDot: "bg-indigo-500",
  },
  emerald: {
    badgeBg: "bg-emerald-50",
    badgeText: "text-emerald-700",
    pillActive: "bg-emerald-600 text-white border-emerald-600",
    cardAccentGradient: "from-emerald-50/90 via-teal-50/40 to-white",
    accentDot: "bg-emerald-500",
  },
  violet: {
    badgeBg: "bg-violet-50",
    badgeText: "text-violet-700",
    pillActive: "bg-violet-600 text-white border-violet-600",
    cardAccentGradient: "from-violet-50/90 via-purple-50/40 to-white",
    accentDot: "bg-violet-500",
  },
  cyan: {
    badgeBg: "bg-cyan-50",
    badgeText: "text-cyan-700",
    pillActive: "bg-cyan-600 text-white border-cyan-600",
    cardAccentGradient: "from-cyan-50/90 via-sky-50/40 to-white",
    accentDot: "bg-cyan-500",
  },
  orange: {
    badgeBg: "bg-orange-50",
    badgeText: "text-orange-700",
    pillActive: "bg-orange-500 text-white border-orange-500",
    cardAccentGradient: "from-orange-50/90 via-amber-50/40 to-white",
    accentDot: "bg-orange-500",
  },
  teal: {
    badgeBg: "bg-teal-50",
    badgeText: "text-teal-700",
    pillActive: "bg-teal-600 text-white border-teal-600",
    cardAccentGradient: "from-teal-50/90 via-emerald-50/40 to-white",
    accentDot: "bg-teal-500",
  },
};

export function getTagTheme(colorToken?: string): TagThemeStyle {
  return THEME_MAP[colorToken || "rose"] ?? THEME_MAP.rose;
}

export function formatRelativeDate(isoDate: string): string {
  const date = new Date(isoDate);
  const diffDays = Math.floor((Date.now() - date.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays <= 0) return "今天";
  if (diffDays === 1) return "昨天";
  if (diffDays < 7) return `${diffDays}天前`;
  if (diffDays < 30) return `${Math.floor(diffDays / 7)}周前`;
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}
