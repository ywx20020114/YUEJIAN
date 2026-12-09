import crypto from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { appConfig } from "@/lib/config";
import type { UserRole } from "@/types/domain";

/**
 * 安全与身份鉴权工具模块。
 *
 * - 密码哈希采用 Node 原生 crypto.scrypt + 16 字节随机盐 + timingSafeEqual 恒定时间比对。
 * - 会话令牌采用 HS256 签名 JWT，存入 HttpOnly + SameSite=Lax Cookie，无外部鉴权服务依赖。
 */

const SCRYPT_KEYLEN = 64;

export interface SessionPayload {
  userId: string;
  email: string;
  role: UserRole;
}

/**
 * 对明文密码进行不可逆加盐哈希。
 * 存储格式：`scrypt$<hex_salt>$<hex_derived_key>`
 */
export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString("hex");
  const derivedKey = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(password, salt, SCRYPT_KEYLEN, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
  return `scrypt$${salt}$${derivedKey.toString("hex")}`;
}

/**
 * 校验明文密码与已存储哈希是否匹配。
 */
export async function verifyPassword(
  password: string,
  storedHash: string
): Promise<boolean> {
  const parts = storedHash.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") {
    return false;
  }
  const [, salt, keyHex] = parts;
  const expectedKey = Buffer.from(keyHex, "hex");
  const derivedKey = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(password, salt, SCRYPT_KEYLEN, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
  if (derivedKey.length !== expectedKey.length) {
    return false;
  }
  return crypto.timingSafeEqual(derivedKey, expectedKey);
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
