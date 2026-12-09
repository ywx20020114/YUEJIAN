import { AppError } from "@/lib/api-response";
import { prisma } from "@/lib/prisma";
import { hashPassword, signSessionToken, verifyPassword } from "@/lib/security";
import { EmailVerificationService } from "@/services/email-verification.service";
import type { UserProfileDTO, UserRole } from "@/types/domain";

/**
 * 用户与兴趣画像服务。
 * 负责注册（含邮箱验证码核验）、登录、会话签发以及兴趣标签的读取与更新。
 */
export class UserService {
  public async register(input: {
    email: string;
    code: string;
    password: string;
    displayName: string;
    affiliation?: string;
  }): Promise<{ profile: UserProfileDTO; token: string }> {
    const emailNormalized = input.email.trim().toLowerCase();

    const existing = await prisma.user.findUnique({
      where: { email: emailNormalized },
    });
    if (existing) {
      throw new AppError("该邮箱已注册，请直接登录", 409, "EMAIL_EXISTS");
    }

    const otpService = new EmailVerificationService();
    await otpService.verifyAndConsumeCode(emailNormalized, input.code, "REGISTER");

    const passwordHash = await hashPassword(input.password);
    const user = await prisma.user.create({
      data: {
        email: emailNormalized,
        passwordHash,
        displayName: input.displayName.trim(),
        affiliation: input.affiliation?.trim() || "",
        role: "RESEARCHER",
        emailVerified: true,
        isAcademicEmail: EmailVerificationService.isAcademicDomain(emailNormalized),
        onboardingCompleted: false,
      },
    });

    const token = await signSessionToken({
      userId: user.id,
      email: user.email,
      role: user.role as UserRole,
    });

    const profile = await this.getProfileById(user.id);
    if (!profile) {
      throw new AppError("创建用户档案失败", 500, "PROFILE_CREATE_FAILED");
    }

    return { profile, token };
  }

  public async login(input: {
    email: string;
    password: string;
  }): Promise<{ profile: UserProfileDTO; token: string }> {
    const emailNormalized = input.email.trim().toLowerCase();
    const user = await prisma.user.findUnique({
      where: { email: emailNormalized },
    });

    if (!user) {
      throw new AppError("邮箱或密码不正确", 401, "INVALID_CREDENTIALS");
    }

    const valid = await verifyPassword(input.password, user.passwordHash);
    if (!valid) {
      throw new AppError("邮箱或密码不正确", 401, "INVALID_CREDENTIALS");
    }

    const token = await signSessionToken({
      userId: user.id,
      email: user.email,
      role: user.role as UserRole,
    });

    const profile = await this.getProfileById(user.id);
    if (!profile) {
      throw new AppError("用户信息读取失败", 500, "PROFILE_LOAD_FAILED");
    }

    return { profile, token };
  }

  public async getProfileById(userId: string): Promise<UserProfileDTO | null> {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: {
        interests: {
          include: { tag: true },
          orderBy: { tag: { sortOrder: "asc" } },
        },
        interactions: true,
      },
    });

    if (!user) return null;

    return {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      affiliation: user.affiliation,
      role: user.role as UserRole,
      onboardingCompleted: user.onboardingCompleted,
      interests: user.interests.map((ui) => ({
        id: ui.tag.id,
        slug: ui.tag.slug,
        name: ui.tag.name,
        shortName: ui.tag.shortName,
        category: ui.tag.category,
        description: ui.tag.description,
        colorToken: ui.tag.colorToken,
        sortOrder: ui.tag.sortOrder,
        weight: ui.weight,
      })),
      stats: {
        likesCount: user.interactions.filter((i) => i.type === "LIKE").length,
        bookmarksCount: user.interactions.filter((i) => i.type === "BOOKMARK").length,
      },
    };
  }

  public async updateUserInterests(
    userId: string,
    tagSlugs: string[]
  ): Promise<UserProfileDTO> {
    const uniqueSlugs = Array.from(new Set(tagSlugs));
    const tags = await prisma.interestTag.findMany({
      where: { slug: { in: uniqueSlugs } },
    });

    if (tags.length === 0) {
      throw new AppError("请至少选择 1 个有效的研究兴趣标签", 400, "EMPTY_TAGS");
    }

    await prisma.$transaction(async (tx) => {
      await tx.userInterest.deleteMany({ where: { userId } });
      await tx.userInterest.createMany({
        data: tags.map((tag) => ({
          userId,
          tagId: tag.id,
          weight: 1.0,
        })),
      });
      await tx.user.update({
        where: { id: userId },
        data: { onboardingCompleted: true },
      });
    });

    const updated = await this.getProfileById(userId);
    if (!updated) {
      throw new AppError("用户不存在", 404, "USER_NOT_FOUND");
    }
    return updated;
  }
}
