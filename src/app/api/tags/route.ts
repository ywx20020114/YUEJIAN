import { errorResponse, okResponse } from "@/lib/api-response";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

/**
 * GET /api/tags
 * 获取所有可用兴趣标签（支持按 category 分组展示，如有机半导体及其未来扩展学科）。
 */
export async function GET() {
  try {
    const tags = await prisma.interestTag.findMany({
      orderBy: [{ category: "asc" }, { sortOrder: "asc" }],
      select: {
        id: true,
        slug: true,
        name: true,
        shortName: true,
        category: true,
        description: true,
        colorToken: true,
        sortOrder: true,
        _count: {
          select: { papers: true },
        },
      },
    });

    return okResponse({
      tags: tags.map((t) => ({
        id: t.id,
        slug: t.slug,
        name: t.name,
        shortName: t.shortName,
        category: t.category,
        description: t.description,
        colorToken: t.colorToken,
        sortOrder: t.sortOrder,
        paperCount: t._count.papers,
      })),
    });
  } catch (err) {
    return errorResponse(err);
  }
}
