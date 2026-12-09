import crypto from "node:crypto";
import { AppError } from "@/lib/api-response";
import { appConfig } from "@/lib/config";
import { prisma } from "@/lib/prisma";
import { type IMailerProvider, SmtpMailerProvider } from "@/services/mailer.service";

const OTP_TTL_MINUTES = 10;
const RESEND_COOLDOWN_SECONDS = 60;
const MAX_ATTEMPTS = 5;

/**
 * 邮箱验证码服务：负责防刷限频、密码学随机 6 位码生成、防暴力猜测锁死与一次性核销。
 */
export class EmailVerificationService {
  private readonly mailer: IMailerProvider;

  constructor(mailer?: IMailerProvider) {
    this.mailer = mailer ?? new SmtpMailerProvider();
  }

  public static isAcademicDomain(email: string): boolean {
    const domain = email.trim().toLowerCase().split("@")[1] || "";
    return (
      domain.endsWith(".edu.cn") ||
      domain.endsWith(".edu") ||
      domain.endsWith(".ac.cn") ||
      domain.endsWith(".cas.cn") ||
      domain.endsWith(".ac.uk") ||
      domain.endsWith(".edu.hk")
    );
  }

  public static generateSixDigitCode(): string {
    return crypto.randomInt(100_000, 1_000_000).toString();
  }

  public static hashCode(email: string, code: string, purpose = "REGISTER"): string {
    return crypto
      .createHmac("sha256", appConfig.authSecret)
      .update(`${purpose}:${email.trim().toLowerCase()}:${code.trim()}`)
      .digest("hex");
  }

  /**
   * 发送注册邮箱验证码（自带已注册检查与 60 秒冷却）。
   */
  public async sendRegisterCode(rawEmail: string): Promise<{
    cooldownSeconds: number;
    expiresInMinutes: number;
    devModeCode?: string;
  }> {
    const email = rawEmail.trim().toLowerCase();

    const existingUser = await prisma.user.findUnique({ where: { email } });
    if (existingUser) {
      throw new AppError("该邮箱已注册，请直接登录", 409, "EMAIL_EXISTS");
    }

    const latest = await prisma.emailVerificationCode.findFirst({
      where: { email, purpose: "REGISTER" },
      orderBy: { createdAt: "desc" },
    });

    if (latest) {
      const elapsedSec = (Date.now() - latest.createdAt.getTime()) / 1000;
      if (elapsedSec < RESEND_COOLDOWN_SECONDS) {
        const waitSec = Math.ceil(RESEND_COOLDOWN_SECONDS - elapsedSec);
        throw new AppError(
          `发送过于频繁，请 ${waitSec} 秒后再试`,
          429,
          "OTP_COOLDOWN"
        );
      }
    }

    const code = EmailVerificationService.generateSixDigitCode();
    const codeHash = EmailVerificationService.hashCode(email, code, "REGISTER");
    const expiresAt = new Date(Date.now() + OTP_TTL_MINUTES * 60 * 1000);

    const record = await prisma.emailVerificationCode.create({
      data: {
        email,
        codeHash,
        purpose: "REGISTER",
        expiresAt,
      },
    });

    try {
      const sendRes = await this.mailer.sendVerificationCode({
        to: email,
        code,
        ttlMinutes: OTP_TTL_MINUTES,
      });

      return {
        cooldownSeconds: RESEND_COOLDOWN_SECONDS,
        expiresInMinutes: OTP_TTL_MINUTES,
        devModeCode: sendRes.devModeCode,
      };
    } catch (err) {
      // 发送失败时撤销刚写入的记录，允许用户立即修正后重试而不必等 60 秒
      await prisma.emailVerificationCode
        .delete({ where: { id: record.id } })
        .catch(() => undefined);
      throw err;
    }
  }

  /**
   * 校验并一次性核销邮箱验证码（支持防暴力枚举锁死与恒定时间比对）。
   */
  public async verifyAndConsumeCode(
    rawEmail: string,
    rawCode: string,
    purpose = "REGISTER"
  ): Promise<void> {
    const email = rawEmail.trim().toLowerCase();
    const code = rawCode.trim();

    if (!/^\d{6}$/.test(code)) {
      throw new AppError("请输入 6 位数字邮箱验证码", 400, "INVALID_OTP_FORMAT");
    }

    const record = await prisma.emailVerificationCode.findFirst({
      where: {
        email,
        purpose,
        consumedAt: null,
      },
      orderBy: { createdAt: "desc" },
    });

    if (!record) {
      throw new AppError("请先点击获取邮箱验证码", 400, "OTP_NOT_FOUND");
    }

    if (record.expiresAt.getTime() < Date.now()) {
      throw new AppError("验证码已过期，请重新获取", 400, "OTP_EXPIRED");
    }

    if (record.attempts >= MAX_ATTEMPTS) {
      throw new AppError("验证码错误次数过多，请重新获取新验证码", 429, "OTP_LOCKED");
    }

    const expectedBuf = Buffer.from(record.codeHash, "hex");
    const actualBuf = Buffer.from(
      EmailVerificationService.hashCode(email, code, purpose),
      "hex"
    );

    const matched =
      expectedBuf.length === actualBuf.length &&
      crypto.timingSafeEqual(expectedBuf, actualBuf);

    if (!matched) {
      await prisma.emailVerificationCode.update({
        where: { id: record.id },
        data: { attempts: { increment: 1 } },
      });
      throw new AppError("邮箱验证码不正确，请检查后重试", 400, "OTP_MISMATCH");
    }

    await prisma.emailVerificationCode.update({
      where: { id: record.id },
      data: { consumedAt: new Date() },
    });
  }
}
