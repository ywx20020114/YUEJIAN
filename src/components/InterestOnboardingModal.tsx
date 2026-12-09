"use client";

import React, { useEffect, useState } from "react";
import { Check, Loader2, Sparkles, X } from "lucide-react";
import { clientApi } from "@/lib/client-api";
import { getTagTheme } from "@/lib/tag-theme";
import type { InterestTagDTO, UserProfileDTO } from "@/types/domain";

interface InterestOnboardingModalProps {
  open: boolean;
  allTags: Array<InterestTagDTO & { paperCount?: number }>;
  initialSelectedSlugs: string[];
  canDismiss: boolean;
  onClose: () => void;
  onSaved: (user: UserProfileDTO) => void;
}

/**
 * 科研兴趣标签选择弹窗（注册后引导 & 个人中心随时调整）。
 */
export const InterestOnboardingModal: React.FC<InterestOnboardingModalProps> = ({
  open,
  allTags,
  initialSelectedSlugs,
  canDismiss,
  onClose,
  onSaved,
}) => {
  const [selected, setSelected] = useState<string[]>(initialSelectedSlugs);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setSelected(initialSelectedSlugs);
  }, [initialSelectedSlugs, open]);

  if (!open) return null;

  const toggleSlug = (slug: string) => {
    setSelected((prev) =>
      prev.includes(slug) ? prev.filter((s) => s !== slug) : [...prev, slug]
    );
  };

  const handleSave = async () => {
    if (selected.length === 0) {
      setError("请至少选择 1 个感兴趣的研究方向");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await clientApi.updateInterests(selected);
      onSaved(res.user);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "保存失败");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 backdrop-blur-[2px] sm:items-center sm:p-4">
      <div className="flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl">
        <div className="flex items-start justify-between border-b border-slate-100 px-5 py-4">
          <div>
            <div className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2.5 py-0.5 text-[11px] font-semibold text-brand-600">
              <Sparkles className="h-3 w-3" />
              定制研究雷达
            </div>
            <h3 className="mt-1.5 text-lg font-bold text-slate-900">
              选择你关注的有机半导体方向
            </h3>
            <p className="text-xs text-slate-500">
              推荐算法将根据你的标签权重优先推送匹配文献，支持随时修改
            </p>
          </div>
          {canDismiss && (
            <button
              type="button"
              onClick={onClose}
              className="rounded-full bg-slate-100 p-1.5 text-slate-500 hover:bg-slate-200"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {allTags.map((tag) => {
              const isSelected = selected.includes(tag.slug);
              const theme = getTagTheme(tag.colorToken);
              return (
                <button
                  key={tag.slug}
                  type="button"
                  onClick={() => toggleSlug(tag.slug)}
                  className={`flex flex-col rounded-2xl border p-3.5 text-left transition ${
                    isSelected
                      ? "border-brand-500 bg-rose-50/40 ring-1 ring-brand-500/30"
                      : "border-slate-200 bg-white hover:border-slate-300"
                  }`}
                >
                  <div className="flex w-full items-center justify-between">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${theme.badgeBg} ${theme.badgeText}`}
                    >
                      {tag.shortName}
                    </span>
                    <span
                      className={`flex h-5 w-5 items-center justify-center rounded-full border ${
                        isSelected
                          ? "border-brand-500 bg-brand-500 text-white"
                          : "border-slate-300 bg-white"
                      }`}
                    >
                      {isSelected && <Check className="h-3 w-3" />}
                    </span>
                  </div>
                  <p className="mt-2 text-xs font-bold text-slate-900">{tag.name}</p>
                  <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-slate-500">
                    {tag.description}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        <div className="border-t border-slate-100 px-5 py-4">
          {error && <p className="mb-2 text-xs text-rose-600">{error}</p>}
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-brand-500 py-3 text-sm font-semibold text-white transition hover:bg-brand-600 disabled:opacity-60"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            开启专属文献流（已选 {selected.length} 项）
          </button>
        </div>
      </div>
    </div>
  );
};
