"use client";

import React, { useEffect, useState } from "react";
import {
  Bookmark,
  Check,
  Copy,
  ExternalLink,
  EyeOff,
  FileText,
  Heart,
  Sparkles,
  X,
} from "lucide-react";
import { clientApi } from "@/lib/client-api";
import { formatRelativeDate, getTagTheme } from "@/lib/tag-theme";
import type { InteractionType, PaperCardDTO } from "@/types/domain";

interface PaperDetailSheetProps {
  paper: PaperCardDTO | null;
  requestId?: string;
  onClose: () => void;
  onInteract: (paperId: string, type: InteractionType) => void;
  onSelectRelated: (paper: PaperCardDTO) => void;
}

/**
 * 文献详情抽屉（模仿小红书图文详情页交互，针对科研精读结构化排版）。
 */
export const PaperDetailSheet: React.FC<PaperDetailSheetProps> = ({
  paper,
  requestId,
  onClose,
  onInteract,
  onSelectRelated,
}) => {
  const [related, setRelated] = useState<PaperCardDTO[]>([]);
  const [copiedBib, setCopiedBib] = useState(false);

  const paperId = paper?.id;

  useEffect(() => {
    if (!paperId) return;
    let active = true;
    const openedAt = Date.now();
    setRelated([]);

    clientApi.trackEvent({
      eventType: "DETAIL_OPEN",
      paperId,
      requestId,
    });

    clientApi
      .getPaperDetail(paperId)
      .then((res) => {
        if (active) setRelated(res.related);
      })
      .catch(() => undefined);

    return () => {
      active = false;
      const dwellMs = Date.now() - openedAt;
      if (dwellMs >= 300) {
        clientApi.trackEvent({
          eventType: "DETAIL_DWELL",
          paperId,
          requestId,
          durationMs: dwellMs,
        });
      }
    };
  }, [paperId, requestId]);

  if (!paper) return null;

  const handleCopyCitation = async () => {
    const year = new Date(paper.publishedAt).getFullYear();
    const citationText = `${paper.authors.slice(0, 3).join(", ")}${
      paper.authors.length > 3 ? " et al." : ""
    }. "${paper.title}." ${paper.journal} (${year}). ${
      paper.doi ? `DOI: ${paper.doi}` : paper.url
    }`;
    try {
      await navigator.clipboard.writeText(citationText);
      setCopiedBib(true);
      clientApi.trackEvent({
        eventType: "COPY_CITATION",
        paperId: paper.id,
        requestId,
      });
      setTimeout(() => setCopiedBib(false), 2000);
    } catch {
      // 忽略剪贴板权限错误
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/45 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl"
      >
        {/* 顶部栏 */}
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
          <div className="flex items-center gap-2 overflow-hidden">
            <span className="truncate rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
              {paper.journal}
            </span>
            <span className="shrink-0 text-xs text-slate-400">
              {formatRelativeDate(paper.publishedAt)}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-slate-100 p-1.5 text-slate-500 transition hover:bg-slate-200"
            aria-label="关闭详情"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 可滚动内容区 */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {/* 标签组 */}
          <div className="mb-3 flex flex-wrap gap-1.5">
            {paper.tags.map((t) => {
              const theme = getTagTheme(t.colorToken);
              return (
                <span
                  key={t.id}
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${theme.badgeBg} ${theme.badgeText}`}
                >
                  #{t.shortName}
                </span>
              );
            })}
            {paper.citationCount > 0 && (
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs text-slate-500">
                被引 {paper.citationCount}
              </span>
            )}
          </div>

          {/* 卡片精炼标题 + 原文标题 */}
          <h2 className="text-lg font-bold leading-snug text-slate-900">
            {paper.cardHeadline}
          </h2>
          <p className="mt-1.5 text-xs font-medium leading-relaxed text-slate-500">
            {paper.title}
          </p>

          {/* 作者信息 */}
          <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
            <span className="font-medium text-slate-400">作者：</span>
            <span>{paper.authors.slice(0, 6).join(" · ")}</span>
            {paper.authors.length > 6 && (
              <span className="text-slate-400">等 {paper.authors.length} 人</span>
            )}
          </div>

          {/* 核心速读卡片区 */}
          <div className="mt-4 rounded-2xl border border-rose-100 bg-rose-50/40 p-4">
            <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-brand-600">
              <Sparkles className="h-3.5 w-3.5" />
              <span>核心速读要点</span>
            </div>
            <p className="text-sm font-medium leading-relaxed text-slate-800">
              {paper.oneLineSummary}
            </p>
            {paper.highlights.length > 0 && (
              <ul className="mt-2.5 space-y-1.5 border-t border-rose-100/70 pt-2.5">
                {paper.highlights.map((hl, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2 text-xs leading-relaxed text-slate-700"
                  >
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-500" />
                    <span>{hl}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* 原始英文摘要 */}
          <div className="mt-4">
            <h4 className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
              Abstract 原始摘要
            </h4>
            <p className="rounded-xl bg-slate-50 p-3.5 text-xs leading-relaxed text-slate-600">
              {paper.abstract}
            </p>
          </div>

          {/* 快捷操作链接 */}
          <div className="mt-4 flex flex-wrap gap-2">
            <a
              href={paper.url}
              target="_blank"
              rel="noreferrer"
              onClick={() =>
                clientApi.trackEvent({
                  eventType: "OPEN_ORIGIN",
                  paperId: paper.id,
                  requestId,
                })
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-slate-800"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              查看原文页面
            </a>
            {paper.pdfUrl && (
              <a
                href={paper.pdfUrl}
                target="_blank"
                rel="noreferrer"
                onClick={() =>
                  clientApi.trackEvent({
                    eventType: "OPEN_PDF",
                    paperId: paper.id,
                    requestId,
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
              >
                <FileText className="h-3.5 w-3.5 text-brand-500" />
                直达 PDF
              </a>
            )}
            <button
              type="button"
              onClick={handleCopyCitation}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
            >
              {copiedBib ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-500" />
                  已复制引用
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  复制引用
                </>
              )}
            </button>
          </div>

          {/* 同领域延伸推荐 */}
          {related.length > 0 && (
            <div className="mt-6 border-t border-slate-100 pt-4">
              <h4 className="mb-2.5 text-xs font-bold text-slate-700">
                同类前沿延伸阅读
              </h4>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {related.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectRelated(item)}
                    className="rounded-xl border border-slate-100 bg-slate-50/70 p-3 text-left transition hover:border-slate-200 hover:bg-slate-100/70"
                  >
                    <p className="line-clamp-2 text-xs font-semibold text-slate-800">
                      {item.cardHeadline}
                    </p>
                    <p className="mt-1 truncate text-[11px] text-slate-400">
                      {item.journal} · {formatRelativeDate(item.publishedAt)}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* 底部常驻交互条（点赞 / 收藏 / 不感兴趣） */}
        <div className="pb-safe flex items-center justify-between border-t border-slate-100 bg-white px-5 py-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onInteract(paper.id, "LIKE")}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                paper.userState.liked
                  ? "bg-brand-50 text-brand-600"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              <Heart
                className={`h-4 w-4 ${paper.userState.liked ? "fill-brand-500" : ""}`}
              />
              <span>喜欢 ({paper.likeCount})</span>
            </button>

            <button
              type="button"
              onClick={() => onInteract(paper.id, "BOOKMARK")}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                paper.userState.bookmarked
                  ? "bg-amber-50 text-amber-600"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              <Bookmark
                className={`h-4 w-4 ${
                  paper.userState.bookmarked ? "fill-amber-500" : ""
                }`}
              />
              <span>收藏 ({paper.bookmarkCount})</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              onInteract(paper.id, "DISMISS");
              onClose();
            }}
            className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
          >
            <EyeOff className="h-3.5 w-3.5" />
            <span>减少此类</span>
          </button>
        </div>
      </div>
    </div>
  );
};
