import "server-only";
import { db } from "@/lib/db";
import type { Prisma } from "@prisma/client";

/**
 * Admin categories query layer.
 *
 * Read paths for the Categories CMS (Phase 14). Mutations live in
 * `category-actions.ts`; the public site continues to use
 * `lib/queries/insights.ts` so the two surfaces stay decoupled (admin may see
 * every category, the public filter only categories with published articles).
 */

export type CategoryListItem = {
  id: string;
  slug: string;
  name: string;
  order: number;
  /** Number of articles classified under this category (any status). */
  articleCount: number;
  createdAt: Date;
  updatedAt: Date;
};

export type CategoryListFilter = {
  q?: string;
};

function buildWhere(filter: CategoryListFilter): Prisma.CategoryWhereInput {
  const query = filter.q?.trim();
  if (!query) return {};
  return {
    OR: [
      { name: { contains: query, mode: "insensitive" } },
      { slug: { contains: query, mode: "insensitive" } },
    ],
  };
}

/**
 * Deterministic ordering for the admin table: public order ASC, then name ASC,
 * exactly matching the published Insights category filter.
 */
const ORDER = [{ order: "asc" as const }, { name: "asc" as const }];

const listSelect = {
  id: true,
  slug: true,
  name: true,
  order: true,
  createdAt: true,
  updatedAt: true,
  _count: { select: { articles: true } },
} as const;

type CategoryRow = {
  id: string;
  slug: string;
  name: string;
  order: number;
  createdAt: Date;
  updatedAt: Date;
  _count: { articles: number };
};

function toListItem(row: CategoryRow): CategoryListItem {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    order: row.order,
    articleCount: row._count.articles,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/** Searchable category listing for the admin table, ordered deterministically. */
export async function listCategories(
  filter: CategoryListFilter = {},
): Promise<CategoryListItem[]> {
  const rows = await db.category.findMany({
    where: buildWhere(filter),
    orderBy: ORDER,
    select: listSelect,
  });
  return rows.map(toListItem);
}

/** Full category record (for the editor), or null when the id doesn't exist. */
export async function getCategoryAdmin(id: string): Promise<CategoryListItem | null> {
  const row = await db.category.findUnique({
    where: { id },
    select: listSelect,
  });
  return row ? toListItem(row) : null;
}