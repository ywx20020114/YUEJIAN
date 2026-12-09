import crypto from "node:crypto";

/**
 * 纯 Node.js 密码哈希与校验模块（无 Next.js 运行时依赖，供服务端与 CLI 种子脚本共用）。
 * 采用 crypto.scrypt + 16 字节随机盐 + timingSafeEqual 恒定时间比对。
 */

const SCRYPT_KEYLEN = 64;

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
