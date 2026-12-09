"use client";

import React from "react";
import { Bookmark, Heart } from "lucide-react";
import { JournalTierEvaluator } from "@/core/recommender/venue-tier";
import { getTagTheme } from "@/lib/tag-theme";
import type { InteractionType, PaperCardDTO } from "@/types/domain";

interface PaperCardProps {
  paper: PaperCardDTO;
  onSelect: (paper: PaperCardDTO) => void;
  onInteract: (paperId: string, type: InteractionType) => void;
}

const TIER_CARD_STYLE: Record<
  "S" | "A" | "B" | "C" | "PREPRINT",
  {
    container: string;
    title: string;
    journal: string;
  }
> = {
  S: {
    container:
      "min-h-[196px] p-4 sm:p-5 border-amber-200/80 bg-gradient-to-br from-amber-50/75 via-rose-50/25 to-white",
    title: "text-[16px] sm:text-[17px] font-extrabold leading-[1.48] text-slate-950",
    journal: "text-[11.5px] font-bold text-slate-800",
  },
  A: {
    container:
      "min-h-[158px] p-4 border-slate-200/80 bg-gradient-to-br from-slate-50/90 to-white",
    title: "text-[14.5px] sm:text-[15px] font-bold leading-[1.46] text-slate-900",
    journal: "text-[11px] font-semibold text-slate-700",
  },
  B: {
    container: "min-h-[126px] p-3.5 border-slate-100 bg-white",
    title: "text-[13.5px] font-semibold leading-[1.44] text-slate-900",
    journal: "text-[10.5px] font-medium text-slate-600",
  },
  C: {
    container: "p-2.5 sm:p-3 border-slate-100 bg-white",
    title: "text-[12.5px] font-medium leading-[1.4] text-slate-800",
    journal: "text-[10px] font-normal text-slate-500",
  },
  PREPRINT: {
    container: "p-2.5 sm:p-3 border-slate-100 bg-white/95",
    title: "text-[12.5px] font-medium leading-[1.4] text-slate-800",
    journal: "text-[10px] font-normal text-slate-500",
  },
};

/**
 * 极简科研文献卡片组件。
 *
 * 视觉与信息结构：
 * - 仅保留 3 个核心元素：大方向标签 + 完整中文题目（不截断）+ 期刊名字；
 * - 卡片体量、留白与字号随期刊等级（S / A / B / C / 预印本）自然分级：
 *   高水平顶刊卡片更大更醒目，普通期刊与预印本卡片更紧凑，形成清晰直观的视觉优先级。
 */
export const PaperCard: React.FC<PaperCardProps> = ({
  paper,
  onSelect,
  onInteract,
}) => {
  const primaryTag = paper.tags[0];
  const theme = getTagTheme(primaryTag?.colorToken);
  const tier =
    paper.venueTier ??
    JournalTierEvaluator.evaluate(paper.journal, paper.sourceType).tier;
  const tierStyle = TIER_CARD_STYLE[tier];
  const cleanJournal = paper.journal.replace(/\s*·\s*Curated/i, "").trim();

  return (
    <article
      onClick={() => onSelect(paper)}
      className={`group mb-2.5 flex cursor-pointer flex-col justify-between gap-3 rounded-2xl border shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:shadow-card-hover active:scale-[0.99] sm:mb-3 ${tierStyle.container}`}
    >
      <div>
        {/* 1. 大方向标签 */}
        <div className="mb-2 flex items-center justify-between gap-2">
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${theme.badgeBg} ${theme.badgeText}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${theme.accentDot}`} />
            {primaryTag?.shortName || "有机半导体"}
          </span>
        </div>

        {/* 2. 完整中文文章题目（严格不截断） */}
        <h3 className={`break-words tracking-tight ${tierStyle.title}`}>
          {paper.cardHeadline}
        </h3>
      </div>

      {/* 3. 期刊名字 + 极简角落互动 */}
      <div className="flex items-center justify-between gap-2 border-t border-slate-100/80 pt-2">
        <span className={`min-w-0 flex-1 truncate ${tierStyle.journal}`}>
          {cleanJournal}
        </span>

        <div
          className="flex shrink-0 items-center gap-2"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            aria-label="喜欢文献"
            onClick={() => onInteract(paper.id, "LIKE")}
            className={`flex items-center gap-0.5 text-[10px] transition-colors ${
              paper.userState.liked
                ? "font-semibold text-brand-500"
                : "text-slate-300 hover:text-slate-500"
            }`}
          >
            <Heart
              className={`h-3 w-3 ${paper.userState.liked ? "fill-brand-500" : ""}`}
            />
            {paper.likeCount > 0 && <span>{paper.likeCount}</span>}
          </button>

          <button
            type="button"
            aria-label="收藏文献"
            onClick={() => onInteract(paper.id, "BOOKMARK")}
            className={`flex items-center gap-0.5 text-[10px] transition-colors ${
              paper.userState.bookmarked
                ? "font-semibold text-amber-500"
                : "text-slate-300 hover:text-slate-500"
            }`}
          >
            <Bookmark
              className={`h-3 w-3 ${paper.userState.bookmarked ? "fill-amber-500" : ""}`}
            />
            {paper.bookmarkCount > 0 && <span>{paper.bookmarkCount}</span>}
          </button>
        </div>
      </div>
    </article>
  );
};
