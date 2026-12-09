import nodemailer from "nodemailer";
import { AppError } from "@/lib/api-response";
import { appConfig } from "@/lib/config";

export interface IMailerProvider {
  sendVerificationCode(params: { to: string; code: string; ttlMinutes: number }): Promise<{
    delivered: boolean;
    devModeCode?: string;
  }>;
}

/**
 * 邮件发送适配器（支持国内 163 / QQ / 企业邮箱 SMTP，及开发环境控制台回显）。
 */
export class SmtpMailerProvider implements IMailerProvider {
  public isSmtpConfigured(): boolean {
    return Boolean(
      appConfig.smtp.host && appConfig.smtp.user && appConfig.smtp.pass
    );
  }

  public async sendVerificationCode(params: {
    to: string;
    code: string;
    ttlMinutes: number;
  }): Promise<{ delivered: boolean; devModeCode?: string }> {
    if (!this.isSmtpConfigured()) {
      if (process.env.NODE_ENV !== "production") {
        console.info(
          `[EmailOTP DEV] 未配置 SMTP，验证码打印至控制台 -> ${params.to}: ${params.code} (${params.ttlMinutes}分钟内有效)`
        );
        return { delivered: true, devModeCode: params.code };
      }
      throw new AppError(
        "邮件验证码服务尚未配置 SMTP，请联系管理员检查环境变量",
        503,
        "SMTP_NOT_CONFIGURED"
      );
    }

    const transporter = nodemailer.createTransport({
      host: appConfig.smtp.host,
      port: appConfig.smtp.port,
      secure: appConfig.smtp.secure,
      auth: {
        user: appConfig.smtp.user,
        pass: appConfig.smtp.pass,
      },
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 12_000,
    });

    const fromDisplay = appConfig.smtp.from.includes("<")
      ? appConfig.smtp.from
      : `阅见 YueJian <${appConfig.smtp.from || appConfig.smtp.user}>`;

    try {
      await transporter.sendMail({
        from: fromDisplay,
        to: params.to,
        subject: `【阅见】你的注册验证码是 ${params.code}`,
        text: `你好！欢迎注册 阅见 YueJian（每天，阅见值得跟的论文）。\n\n你的邮箱验证码为：${params.code}\n有效期 ${params.ttlMinutes} 分钟，请勿泄露给他人。`,
        html: `
          <div style="font-family:-apple-system,BlinkMacSystemFont,'PingFang SC','Microsoft YaHei',sans-serif;max-width:480px;margin:0 auto;padding:28px 24px;background:#f8fafc;border-radius:16px;color:#0f172a;">
            <div style="background:#ffffff;border-radius:14px;padding:28px 24px;border:1px solid #e2e8f0;">
              <h2 style="margin:0 0 6px;font-size:18px;color:#0f172a;">阅见 YueJian</h2>
              <p style="margin:0 0 20px;font-size:12px;color:#64748b;">每天，阅见值得跟的论文</p>
              <p style="margin:0 0 14px;font-size:14px;line-height:1.6;">你好，你正在注册科研文献推荐平台 <strong>阅见</strong>，请使用以下 6 位验证码完成验证：</p>
              <div style="margin:18px 0;padding:14px 18px;background:#fff1f2;border:1px dashed #fda4af;border-radius:12px;text-align:center;font-size:28px;font-weight:800;letter-spacing:8px;color:#e11d48;">
                ${params.code}
              </div>
              <p style="margin:0;font-size:12px;color:#64748b;line-height:1.6;">
                验证码在 <strong>${params.ttlMinutes} 分钟</strong> 内有效。如非本人操作，请忽略此邮件。
              </p>
            </div>
          </div>
        `,
      });
      return { delivered: true };
    } catch (err) {
      console.error("[SMTP_SEND_ERROR]", err);
      throw new AppError(
        "验证码邮件发送失败，请检查邮箱地址或稍后重试",
        502,
        "SMTP_SEND_FAILED"
      );
    }
  }
}
