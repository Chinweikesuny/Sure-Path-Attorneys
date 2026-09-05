import "server-only";
import { db } from "@/lib/db";
import type { Prisma } from "@prisma/client";

/**
 * Admin tags query layer.
 *
 * Read paths for the Tags CMS (Phase 14). Mutations live in `tag-actions.ts`;
 * the public site continues to use `lib/queries/insights.ts` where tags are
 * read-only display chips.
 */

export type TagListItem = {
  id: string;
  slug: string;
  name: string;
  /** Number of articles carrying this tag (any status). */
  articleCount: number;
  createdAt: Date;
  updatedAt: Date;
};

export type TagListFilter = {
  q?: string;
};

function buildWhere(filter: TagListFilter): Prisma.TagWhereInput {
  const query = filter.q?.trim();
  if (!query) return {};
  return {
    OR: [
      { name: { contains: query, mode: "insensitive" } },
      { slug: { contains: query, mode: "insensitive" } },
    ],
  };
}

const listSelect = {
  id: true,
  slug: true,
  name: true,
  createdAt: true,
  updatedAt: true,
  _count: { select: { articles: true } },
} as const;

type TagRow = {
  id: string;
  slug: string;
  name: string;
  createdAt: Date;
  updatedAt: Date;
  _count: { articles: number };
};

function toListItem(row: TagRow): TagListItem {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    articleCount: row._count.articles,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/** Searchable tag listing for the admin table, alphabetical. */
export async function listTags(filter: TagListFilter = {}): Promise<TagListItem[]> {
  const rows = await db.tag.findMany({
    where: buildWhere(filter),
    orderBy: [{ name: "asc" }],
    select: listSelect,
  });
  return rows.map(toListItem);
}

/** Full tag record (for the editor), or null when the id doesn't exist. */
export async function getTagAdmin(id: string): Promise<TagListItem | null> {
  const row = await db.tag.findUnique({
    where: { id },
    select: listSelect,
  });
  return row ? toListItem(row) : null;
}