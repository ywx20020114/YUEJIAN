import { z } from "zod";
import { errorResponse, okResponse } from "@/lib/api-response";
import { appConfig } from "@/lib/config";
import { UserService } from "@/services/user.service";

const loginSchema = z.object({
  email: z.string().email("请输入有效的邮箱地址"),
  password: z.string().min(1, "请输入密码"),
});

/**
 * POST /api/auth/login
 * 科研人员登录接口。
 */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = loginSchema.parse(body);

    const userService = new UserService();
    const { profile, token } = await userService.login(parsed);

    const response = okResponse({ user: profile });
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
