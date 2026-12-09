import { errorResponse, okResponse } from "@/lib/api-response";
import { getSessionFromCookies } from "@/lib/security";
import { UserService } from "@/services/user.service";

export const dynamic = "force-dynamic";

/**
 * GET /api/auth/me
 * 获取当前已登录用户的完整档案与兴趣标签。未登录返回 `{ user: null }`。
 */
export async function GET() {
  try {
    const session = await getSessionFromCookies();
    if (!session) {
      return okResponse({ user: null });
    }

    const userService = new UserService();
    const profile = await userService.getProfileById(session.userId);
    return okResponse({ user: profile });
  } catch (err) {
    return errorResponse(err);
  }
}
