"use client";

import React, { useEffect, useState } from "react";
import { Loader2, MailCheck, Sparkles, X } from "lucide-react";
import { clientApi } from "@/lib/client-api";
import type { UserProfileDTO } from "@/types/domain";

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: (user: UserProfileDTO, isNewUser: boolean) => void;
}

/**
 * 极简注册/登录弹窗，注册支持 6 位邮箱验证码核验与 60 秒重发倒计时，
 * 并内置“一键体验科研测试账号”以便内测人员快速上手。
 */
export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  onClose,
  onSuccess,
}) => {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [affiliation, setAffiliation] = useState("");
  const [loading, setLoading] = useState(false);
  const [sendingCode, setSendingCode] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [countdown]);

  if (!open) return null;

  const handleSendCode = async () => {
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      setError("请先输入有效的邮箱地址");
      return;
    }

    setSendingCode(true);
    setError(null);
    setInfoMsg(null);
    try {
      const res = await clientApi.sendRegisterCode(trimmedEmail);
      setCountdown(res.cooldownSeconds || 60);
      if (res.devModeCode) {
        setCode(res.devModeCode);
        setInfoMsg(`本地开发模式（未配 SMTP）：已自动填入验证码 ${res.devModeCode}`);
      } else {
        setInfoMsg(`验证码已发送至 ${trimmedEmail}，${res.expiresInMinutes} 分钟内有效`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "验证码发送失败");
    } finally {
      setSendingCode(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      if (mode === "login") {
        const res = await clientApi.login({ email, password });
        onSuccess(res.user, !res.user.onboardingCompleted);
      } else {
        const res = await clientApi.register({
          email,
          code,
          password,
          displayName,
          affiliation,
        });
        onSuccess(res.user, true);
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "操作失败");
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await clientApi.login({
        email: "demo@yuejian.cn",
        password: "yuejian2026",
      });
      onSuccess(res.user, false);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "演示账号登录失败");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[92vh] w-full max-w-sm overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl"
      >
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-lg font-bold text-slate-900">
              {mode === "login" ? "登录阅见 YueJian" : "注册科研账号"}
            </h3>
            <p className="text-xs text-slate-500">
              每天，阅见值得跟的论文 · 有机半导体前沿雷达
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-slate-100 p-1.5 text-slate-500 hover:bg-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 模式切换 Tab */}
        <div className="mb-4 grid grid-cols-2 rounded-2xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => {
              setMode("login");
              setError(null);
              setInfoMsg(null);
            }}
            className={`rounded-xl py-1.5 text-xs font-semibold transition ${
              mode === "login" ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"
            }`}
          >
            账号登录
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("register");
              setError(null);
              setInfoMsg(null);
            }}
            className={`rounded-xl py-1.5 text-xs font-semibold transition ${
              mode === "register"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-500"
            }`}
          >
            新用户注册
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          {mode === "register" && (
            <>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  姓名 / 昵称 *
                </label>
                <input
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="例如：张博士"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-500"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  课题组 / 院校单位（选填）
                </label>
                <input
                  type="text"
                  value={affiliation}
                  onChange={(e) => setAffiliation(e.target.value)}
                  placeholder="例如：中科院化学所 / 某高校材料学院"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-500"
                />
              </div>
            </>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              邮箱 *
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="researcher@university.edu.cn"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-500"
            />
          </div>

          {mode === "register" && (
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                邮箱验证码 *
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  maxLength={6}
                  pattern="\d{6}"
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  placeholder="6 位数字验证码"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm tracking-widest outline-none focus:border-brand-500"
                />
                <button
                  type="button"
                  disabled={sendingCode || countdown > 0}
                  onClick={handleSendCode}
                  className="shrink-0 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {sendingCode ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : countdown > 0 ? (
                    `${countdown}s 后重发`
                  ) : (
                    "获取验证码"
                  )}
                </button>
              </div>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              密码 *
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="至少 6 位字符"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-500"
            />
          </div>

          {infoMsg && (
            <p className="flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-2 text-xs text-emerald-700">
              <MailCheck className="h-3.5 w-3.5 shrink-0" />
              <span>{infoMsg}</span>
            </p>
          )}

          {error && (
            <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-600">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-brand-500 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-600 disabled:opacity-60"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            {mode === "login" ? "登录" : "验证邮箱并注册"}
          </button>
        </form>

        <div className="mt-4 border-t border-slate-100 pt-3">
          <button
            type="button"
            onClick={handleDemoLogin}
            disabled={loading}
            className="flex w-full items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-slate-50 py-2.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
          >
            <Sparkles className="h-3.5 w-3.5 text-brand-500" />
            一键体验测试账号（demo@yuejian.cn）
          </button>
        </div>
      </div>
    </div>
  );
};
