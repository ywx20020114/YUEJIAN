import { z } from "zod";
import { AppError, errorResponse, okResponse } from "@/lib/api-response";
import { getSessionFromCookies } from "@/lib/security";
import { UserService } from "@/services/user.service";

const updateInterestsSchema = z.object({
  tagSlugs: z
    .array(z.string().min(1))
    .min(1, "请至少选择 1 个感兴趣的研究方向")
    .max(20, "最多选择 20 个标签"),
});

/**
 * PUT /api/user/interests
 * 更新当前用户的科研兴趣标签并标记完成新手引导。
 */
export async function PUT(req: Request) {
  try {
    const session = await getSessionFromCookies();
    if (!session) {
      throw new AppError("请先登录后再设置兴趣标签", 401, "UNAUTHORIZED");
    }

    const body = await req.json();
    const parsed = updateInterestsSchema.parse(body);

    const userService = new UserService();
    const profile = await userService.updateUserInterests(
      session.userId,
      parsed.tagSlugs
    );

    return okResponse({ user: profile });
  } catch (err) {
    return errorResponse(err);
  }
}
