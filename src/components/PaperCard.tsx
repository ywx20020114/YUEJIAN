"use client";

import React from "react";
import { Bookmark, Heart, Sparkles } from "lucide-react";
import { formatRelativeDate, getTagTheme } from "@/lib/tag-theme";
import type { InteractionType, PaperCardDTO } from "@/types/domain";

interface PaperCardProps {
  paper: PaperCardDTO;
  onSelect: (paper: PaperCardDTO) => void;
  onInteract: (paperId: string, type: InteractionType) => void;
}

/**
 * 小红书风格科研文献卡片组件。
 *
 * 设计要点：
 * - 顶部柔和领域色带承载来源期刊、时间与“推荐理由”，替代杂乱配图，保持科研克制美感；
 * - 中部大字标题 + 一句话结论，实现 3 秒快速扫读判断相关性；
 * - 底部展示第一作者与极简点赞/收藏按钮，支持零跳转即时交互。
 */
export const PaperCard: React.FC<PaperCardProps> = ({
  paper,
  onSelect,
  onInteract,
}) => {
  const primaryTag = paper.tags[0];
  const theme = getTagTheme(primaryTag?.colorToken);
  const firstAuthor = paper.authors[0] || "Research Team";

  return (
    <article
      onClick={() => onSelect(paper)}
      className="group mb-3 break-inside-avoid cursor-pointer overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:shadow-card-hover active:scale-[0.99]"
    >
      {/* 卡片视觉封面区：低饱和度科研学术头图 */}
      <div
        className={`bg-gradient-to-br ${theme.cardAccentGradient} border-b border-slate-100/70 px-3.5 pb-3 pt-3.5`}
      >
        <div className="mb-2 flex items-center justify-between gap-1.5">
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${theme.badgeBg} ${theme.badgeText}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${theme.accentDot}`} />
            {primaryTag?.shortName || "有机半导体"}
          </span>

          <span className="truncate text-[10px] font-medium text-slate-400">
            {formatRelativeDate(paper.publishedAt)}
          </span>
        </div>

        {/* 卡片大字核心标题 */}
        <h3 className="line-clamp-3 text-[14px] font-bold leading-snug tracking-tight text-slate-900">
          {paper.cardHeadline}
        </h3>

        {/* 推荐理由微标签 */}
        {paper.recommendationReason && (
          <div className="mt-2 inline-flex items-center gap-1 rounded-md bg-white/80 px-1.5 py-0.5 text-[10px] font-medium text-slate-500 backdrop-blur-sm">
            <Sparkles className="h-2.5 w-2.5 text-brand-500" />
            <span>{paper.recommendationReason}</span>
          </div>
        )}
      </div>

      {/* 卡片正文与交互底栏 */}
      <div className="px-3.5 py-2.5">
        <p className="line-clamp-3 text-[12px] leading-relaxed text-slate-600">
          {paper.oneLineSummary}
        </p>

        {/* 期刊/来源标识与细分标签 */}
        <div className="mt-2.5 flex flex-wrap items-center gap-1">
          <span className="max-w-[130px] truncate rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
            {paper.journal}
          </span>
          {paper.sourceType === "PREPRINT" && (
            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-500">
              预印本
            </span>
          )}
        </div>

        {/* 底部作者与点赞收藏交互行 */}
        <div className="mt-3 flex items-center justify-between border-t border-slate-50 pt-2">
          <div className="flex min-w-0 items-center gap-1.5">
            <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[10px] font-bold text-slate-600">
              {firstAuthor.charAt(0).toUpperCase()}
            </div>
            <span className="truncate text-[11px] text-slate-500">{firstAuthor}</span>
          </div>

          <div
            className="flex items-center gap-2.5"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              aria-label="喜欢文献"
              onClick={() => onInteract(paper.id, "LIKE")}
              className={`flex items-center gap-1 text-[11px] transition-colors ${
                paper.userState.liked
                  ? "font-semibold text-brand-500"
                  : "text-slate-400 hover:text-slate-600"
              }`}
            >
              <Heart
                className={`h-3.5 w-3.5 ${paper.userState.liked ? "fill-brand-500" : ""}`}
              />
              <span>{paper.likeCount}</span>
            </button>

            <button
              type="button"
              aria-label="收藏文献"
              onClick={() => onInteract(paper.id, "BOOKMARK")}
              className={`flex items-center gap-1 text-[11px] transition-colors ${
                paper.userState.bookmarked
                  ? "font-semibold text-amber-500"
                  : "text-slate-400 hover:text-slate-600"
              }`}
            >
              <Bookmark
                className={`h-3.5 w-3.5 ${
                  paper.userState.bookmarked ? "fill-amber-500" : ""
                }`}
              />
              <span>{paper.bookmarkCount}</span>
            </button>
          </div>
        </div>
      </div>
    </article>
  );
};
