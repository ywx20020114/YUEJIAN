import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { appConfig } from "@/lib/config";
import { hashPassword, verifyPassword } from "@/lib/password";
import type { UserRole } from "@/types/domain";

export { hashPassword, verifyPassword };

/**
 * 安全与身份鉴权工具模块。
 *
 * - 密码哈希采用 Node 原生 crypto.scrypt + 16 字节随机盐 + timingSafeEqual 恒定时间比对。
 * - 会话令牌采用 HS256 签名 JWT，存入 HttpOnly + SameSite=Lax Cookie，无外部鉴权服务依赖。
 */

export interface SessionPayload {
  userId: string;
  email: string;
  role: UserRole;
}

function getSecretKey(): Uint8Array {
  return new TextEncoder().encode(appConfig.authSecret);
}

/**
 * 签发 JWT 会话令牌。
 */
export async function signSessionToken(payload: SessionPayload): Promise<string> {
  return new SignJWT({
    email: payload.email,
    role: payload.role,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(payload.userId)
    .setIssuedAt()
    .setExpirationTime(`${appConfig.sessionMaxAgeSeconds}s`)
    .sign(getSecretKey());
}

/**
 * 验证 JWT 会话令牌并返回载荷；失效或篡改则返回 null。
 */
export async function verifySessionToken(
  token: string
): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    if (!payload.sub || typeof payload.email !== "string") {
      return null;
    }
    return {
      userId: payload.sub,
      email: payload.email,
      role: payload.role === "ADMIN" ? "ADMIN" : "RESEARCHER",
    };
  } catch {
    return null;
  }
}

/**
 * 从当前服务端请求的 Cookie 中读取并解析已登录用户信息。
 */
export async function getSessionFromCookies(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(appConfig.sessionCookieName)?.value;
  if (!token) {
    return null;
  }
  return verifySessionToken(token);
}
