"use client";

import React, { useEffect, useState } from "react";

interface SplashScreenProps {
  onFinish?: () => void;
}

/**
 * 阅见 (YueJian) 启动欢迎动画遮罩层。
 *
 * 视觉语言与应用图标（深海蓝背景 + 书页之眼）保持统一：
 * - 0ms ~ 500ms：品牌图标弹性浮现 + 青金色光晕呼吸扩散；
 * - 300ms ~ 900ms：应用名「阅见 · YueJian」与核心 Slogan「每天，阅见值得跟的论文」依次逐层揭示；
 * - 1950ms ~ 2400ms：整屏平滑淡出并微幅上移，无缝切换至主推荐流；
 * - 支持右上角一键「跳过」，兼顾仪式感与科研效率。
 */
export const SplashScreen: React.FC<SplashScreenProps> = ({ onFinish }) => {
  const [phase, setPhase] = useState<"entering" | "leaving" | "done">("entering");

  useEffect(() => {
    const leaveTimer = setTimeout(() => {
      setPhase("leaving");
    }, 1950);

    const doneTimer = setTimeout(() => {
      setPhase("done");
      onFinish?.();
    }, 2400);

    return () => {
      clearTimeout(leaveTimer);
      clearTimeout(doneTimer);
    };
  }, [onFinish]);

  const handleSkip = () => {
    setPhase("leaving");
    setTimeout(() => {
      setPhase("done");
      onFinish?.();
    }, 260);
  };

  if (phase === "done") return null;

  return (
    <div
      aria-label="欢迎使用阅见"
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden bg-gradient-to-b from-[#091326] via-[#102142] to-[#0B1730] px-6 text-white transition-all duration-500 ease-out ${
        phase === "leaving"
          ? "pointer-events-none scale-[1.03] opacity-0"
          : "scale-100 opacity-100"
      }`}
    >
      {/* 背景环境光晕 */}
      <div className="pointer-events-none absolute left-1/2 top-1/2 h-80 w-80 -translate-x-1/2 -translate-y-1/2 rounded-full bg-cyan-400/15 blur-[80px] animate-splash-glow" />
      <div className="pointer-events-none absolute left-1/2 top-1/2 h-48 w-48 -translate-x-1/2 -translate-y-1/2 rounded-full bg-amber-400/10 blur-[56px]" />

      {/* 跳过按钮 */}
      <button
        type="button"
        onClick={handleSkip}
        className="pt-safe absolute right-5 top-5 rounded-full border border-white/15 bg-white/10 px-3.5 py-1 text-[11px] font-medium text-white/80 backdrop-blur-sm transition hover:bg-white/20 hover:text-white"
      >
        跳过
      </button>

      {/* 核心视觉舞台 */}
      <div className="relative flex flex-col items-center text-center">
        {/* 动态图标 + 外圈光环 */}
        <div className="relative flex items-center justify-center animate-splash-logo">
          <div className="absolute inset-0 scale-125 rounded-[34px] border border-cyan-300/25 animate-splash-ring" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/icons/icon-192.png"
            alt="阅见 YueJian"
            className="relative h-24 w-24 rounded-[28px] object-cover shadow-[0_20px_50px_rgba(6,182,212,0.28)] ring-1 ring-white/20"
          />
        </div>

        {/* 品牌标题 */}
        <div className="mt-7 flex items-center gap-2 opacity-0 animate-splash-title">
          <span className="text-2xl font-extrabold tracking-wider text-white">
            阅见
          </span>
          <span className="h-4 w-px bg-white/25" />
          <span className="text-sm font-semibold tracking-[0.2em] text-cyan-200/90">
            YUEJIAN
          </span>
        </div>

        {/* 核心 Slogan 动态揭示 */}
        <div className="mt-4 flex flex-col items-center opacity-0 animate-splash-slogan">
          <p className="bg-gradient-to-r from-white via-cyan-100 to-amber-100 bg-clip-text text-lg font-bold tracking-[0.14em] text-transparent sm:text-xl">
            每天，阅见值得跟的论文
          </p>
          <div className="mt-3 h-[2px] w-28 origin-center rounded-full bg-gradient-to-r from-transparent via-cyan-300 to-transparent animate-splash-line" />
        </div>

        {/* 领域徽章 */}
        <p className="mt-5 rounded-full border border-white/10 bg-white/5 px-3.5 py-1 text-[11px] font-medium tracking-wider text-slate-300 opacity-0 backdrop-blur-sm animate-splash-badge">
          有机半导体前沿文献雷达
        </p>
      </div>

      {/* 底部加载律动点 */}
      <div className="pb-safe absolute bottom-10 flex items-center gap-1.5 opacity-70">
        <span className="h-1.5 w-1.5 rounded-full bg-cyan-300 animate-bounce [animation-delay:-0.25s]" />
        <span className="h-1.5 w-1.5 rounded-full bg-cyan-200 animate-bounce [animation-delay:-0.12s]" />
        <span className="h-1.5 w-1.5 rounded-full bg-amber-200 animate-bounce" />
      </div>
    </div>
  );
};
