import { okResponse } from "@/lib/api-response";
import { appConfig } from "@/lib/config";

/**
 * POST /api/auth/logout
 * 退出登录并清除会话 Cookie。
 */
export async function POST() {
  const response = okResponse({ loggedOut: true });
  response.cookies.set(appConfig.sessionCookieName, "", {
    httpOnly: true,
    sameSite: "lax",
    maxAge: 0,
    path: "/",
  });
  return response;
}
