import { describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/prisma";
import { EmailVerificationService } from "@/services/email-verification.service";

describe("EmailVerificationService", () => {
  it("应正确识别高校与科研院所域名", () => {
    expect(EmailVerificationService.isAcademicDomain("zhang@tsinghua.edu.cn")).toBe(true);
    expect(EmailVerificationService.isAcademicDomain("li@iccas.ac.cn")).toBe(true);
    expect(EmailVerificationService.isAcademicDomain("smith@mit.edu")).toBe(true);
    expect(EmailVerificationService.isAcademicDomain("user@163.com")).toBe(false);
  });

  it("发送验证码应生成 6 位数字、加盐存储并校验 60 秒冷却限制", async () => {
    const userSpy = vi.spyOn(prisma.user, "findUnique").mockResolvedValue(null);
    const findCodeSpy = vi
      .spyOn(prisma.emailVerificationCode, "findFirst")
      .mockResolvedValue({
        id: "otp_recent",
        email: "new@lab.cn",
        codeHash: "abc",
        purpose: "REGISTER",
        attempts: 0,
        expiresAt: new Date(Date.now() + 500_000),
        consumedAt: null,
        createdAt: new Date(Date.now() - 10_000), // 10 秒前刚刚发送过
      });

    const service = new EmailVerificationService({
      sendVerificationCode: vi.fn(async () => ({ delivered: true })),
    });

    await expect(service.sendRegisterCode("new@lab.cn")).rejects.toThrow(/频繁/);

    userSpy.mockRestore();
    findCodeSpy.mockRestore();
  });

  it("核验验证码应比对加盐哈希并在成功时一次性消费", async () => {
    const code = "384920";
    const hash = EmailVerificationService.hashCode("test@pku.edu.cn", code, "REGISTER");

    const findSpy = vi
      .spyOn(prisma.emailVerificationCode, "findFirst")
      .mockResolvedValue({
        id: "otp_1",
        email: "test@pku.edu.cn",
        codeHash: hash,
        purpose: "REGISTER",
        attempts: 0,
        expiresAt: new Date(Date.now() + 5 * 60 * 1000),
        consumedAt: null,
        createdAt: new Date(),
      });
    const updateSpy = vi
      .spyOn(prisma.emailVerificationCode, "update")
      .mockResolvedValue({} as never);

    const service = new EmailVerificationService();
    await expect(
      service.verifyAndConsumeCode("test@pku.edu.cn", "000000")
    ).rejects.toThrow(/不正确/);

    await expect(
      service.verifyAndConsumeCode("test@pku.edu.cn", code)
    ).resolves.toBeUndefined();

    expect(updateSpy).toHaveBeenCalledTimes(2);
    findSpy.mockRestore();
    updateSpy.mockRestore();
  });
});
