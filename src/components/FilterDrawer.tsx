"use client";

import React from "react";
import { RotateCcw, X } from "lucide-react";
import type {
  FeedSortMode,
  InterestTagDTO,
  PaperSourceType,
  TimeRangeFilter,
} from "@/types/domain";

interface FilterDrawerProps {
  open: boolean;
  onClose: () => void;
  allTags: Array<InterestTagDTO & { paperCount?: number }>;
  selectedTags: string[];
  onToggleTag: (slug: string) => void;
  sort: FeedSortMode;
  onChangeSort: (sort: FeedSortMode) => void;
  timeRange: TimeRangeFilter;
  onChangeTimeRange: (range: TimeRangeFilter) => void;
  sourceType: PaperSourceType | "ALL";
  onChangeSourceType: (type: PaperSourceType | "ALL") => void;
  onReset: () => void;
}

/**
 * 文献多维筛选抽屉（排序方式 / 发表时间 / 文献类型 / 细分方向多选）。
 */
export const FilterDrawer: React.FC<FilterDrawerProps> = ({
  open,
  onClose,
  allTags,
  selectedTags,
  onToggleTag,
  sort,
  onChangeSort,
  timeRange,
  onChangeTimeRange,
  sourceType,
  onChangeSourceType,
  onReset,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl"
      >
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-base font-bold text-slate-900">筛选文献条件</h3>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onReset}
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs text-slate-500 hover:bg-slate-100"
            >
              <RotateCcw className="h-3 w-3" />
              重置
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-full bg-slate-100 p-1.5 text-slate-500 hover:bg-slate-200"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* 排序方式 */}
        <div className="mb-4">
          <p className="mb-2 text-xs font-semibold text-slate-500">排序方式</p>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { value: "recommended", label: "智能推荐" },
                { value: "latest", label: "最新发布" },
                { value: "popular", label: "最多关注" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => onChangeSort(opt.value)}
                className={`rounded-xl py-2 text-xs font-medium transition ${
                  sort === opt.value
                    ? "bg-slate-900 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* 时间范围 */}
        <div className="mb-4">
          <p className="mb-2 text-xs font-semibold text-slate-500">发表时间</p>
          <div className="grid grid-cols-4 gap-2">
            {(
              [
                { value: "7d", label: "近 7 天" },
                { value: "30d", label: "近 30 天" },
                { value: "90d", label: "近 3 月" },
                { value: "all", label: "全部" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => onChangeTimeRange(opt.value)}
                className={`rounded-xl py-2 text-xs font-medium transition ${
                  timeRange === opt.value
                    ? "bg-slate-900 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* 来源类型 */}
        <div className="mb-4">
          <p className="mb-2 text-xs font-semibold text-slate-500">文献类型</p>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { value: "ALL", label: "全部文献" },
                { value: "JOURNAL", label: "学术期刊" },
                { value: "PREPRINT", label: "arXiv 预印本" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => onChangeSourceType(opt.value)}
                className={`rounded-xl py-2 text-xs font-medium transition ${
                  sourceType === opt.value
                    ? "bg-slate-900 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* 研究方向多选 */}
        <div className="mb-5">
          <p className="mb-2 text-xs font-semibold text-slate-500">
            细分方向筛选（可多选）
          </p>
          <div className="flex flex-wrap gap-1.5">
            {allTags.map((tag) => {
              const active = selectedTags.includes(tag.slug);
              return (
                <button
                  key={tag.slug}
                  type="button"
                  onClick={() => onToggleTag(tag.slug)}
                  className={`rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                    active
                      ? "border-brand-500 bg-brand-50 text-brand-600"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  {tag.shortName}
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full rounded-2xl bg-brand-500 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-600"
        >
          查看筛选结果
        </button>
      </div>
    </div>
  );
};
