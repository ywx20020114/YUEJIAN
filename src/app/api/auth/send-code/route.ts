import { z } from "zod";
import { errorResponse, okResponse } from "@/lib/api-response";
import { EmailVerificationService } from "@/services/email-verification.service";

export const dynamic = "force-dynamic";

const sendCodeSchema = z.object({
  email: z.string().email("请输入有效的科研或常用邮箱地址"),
});

/**
 * POST /api/auth/send-code
 * 发送 6 位数字注册邮箱验证码（60 秒防刷冷却，10 分钟有效）。
 */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = sendCodeSchema.parse(body);

    const otpService = new EmailVerificationService();
    const result = await otpService.sendRegisterCode(parsed.email);

    return okResponse(result);
  } catch (err) {
    return errorResponse(err);
  }
}
