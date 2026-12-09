import { z } from "zod";
import { errorResponse, okResponse } from "@/lib/api-response";
import { appConfig } from "@/lib/config";
import { UserService } from "@/services/user.service";

const registerSchema = z.object({
  email: z.string().email("请输入有效的科研/常用邮箱"),
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "请输入 6 位数字邮箱验证码"),
  password: z.string().min(6, "密码至少需要 6 位").max(64, "密码过长"),
  displayName: z.string().min(1, "请输入昵称或姓名").max(32, "昵称不超过 32 字"),
  affiliation: z.string().max(64, "单位名称不超过 64 字").optional(),
});

/**
 * POST /api/auth/register
 * 科研人员注册接口：校验邮箱验证码后创建账号并下发 HttpOnly 会话 Cookie。
 */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = registerSchema.parse(body);

    const userService = new UserService();
    const { profile, token } = await userService.register(parsed);

    const response = okResponse({ user: profile }, 201);
    response.cookies.set(appConfig.sessionCookieName, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: appConfig.sessionMaxAgeSeconds,
      path: "/",
    });
    return response;
  } catch (err) {
    return errorResponse(err);
  }
}
