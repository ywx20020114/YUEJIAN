import { describe, expect, it } from "vitest";
import {
  hashPassword,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
} from "@/lib/security";

describe("Security & Auth Crypto", () => {
  it("密码加盐哈希应可正确校验且每次生成不同盐值", async () => {
    const hash1 = await hashPassword("yuejian-secret-123");
    const hash2 = await hashPassword("yuejian-secret-123");

    expect(hash1).not.toBe(hash2);
    expect(await verifyPassword("yuejian-secret-123", hash1)).toBe(true);
    expect(await verifyPassword("wrong-password", hash1)).toBe(false);
  });

  it("JWT 会话签发与校验应完整保留用户身份字段", async () => {
    const token = await signSessionToken({
      userId: "user_123",
      email: "researcher@lab.cn",
      role: "RESEARCHER",
    });

    const verified = await verifySessionToken(token);
    expect(verified).toEqual({
      userId: "user_123",
      email: "researcher@lab.cn",
      role: "RESEARCHER",
    });

    const tampered = await verifySessionToken(`${token}tampered`);
    expect(tampered).toBeNull();
  });
});
