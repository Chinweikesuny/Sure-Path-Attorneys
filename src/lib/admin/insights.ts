import "server-only";
import { db } from "@/lib/db";
import { PublishStatus, type Prisma } from "@prisma/client";
import type { CategoryOption, AuthorOption, TagOption } from "@/lib/admin/article-form";

/**
 * Admin insights query layer.
 *
 * Read paths for the Insights CMS. Mutations live in `insights-actions.ts`;
 * the public site continues to use `lib/queries/insights.ts` so the two
 * surfaces stay decoupled (admin may look at any status, the public site only
 * PUBLISHED).
 */

export type ArticleListItem = {
  id: string;
  slug: string;
  title: string;
  status: PublishStatus;
  featured?: boolean;
  createdAt: Date;
  updatedAt: Date;
  publishedAt: Date | null;
  author: { id: string; name: string; title: string; position: string; slug: string };
  category: { id: string; name: string; slug: string };
  tags: { id: string; name: string; slug: string }[];
};

export type ArticleAdmin = ArticleListItem & {
  excerpt: string;
  body: string;
  authorId: string;
  categoryId: string;
  coverUrl: string | null;
  coverMediaId: string | null;
  coverAlt: string | null;
  seoTitle: string | null;
  seoDescription: string | null;
};

export type ArticleSort =
  | "updated-desc"
  | "updated-asc"
  | "created-desc"
  | "title-asc"
  | "title-desc"
  | "published-desc";

export type ArticleListFilter = {
  q?: string;
  status?: PublishStatus;
  categoryId?: string;
  sort?: ArticleSort;
  page?: number;
};

const PAGE_SIZE = 50;

function buildWhere(filter: ArticleListFilter): Prisma.ArticleWhereInput {
  const query = filter.q?.trim();
  const where: Prisma.ArticleWhereInput = {};
  if (query) {
    where.OR = [
      { title: { contains: query, mode: "insensitive" } },
      { slug: { contains: query, mode: "insensitive" } },
      { excerpt: { contains: query, mode: "insensitive" } },
      { author: { name: { contains: query, mode: "insensitive" } } },
    ];
  }
  if (filter.status) where.status = filter.status;
  if (filter.categoryId) where.categoryId = filter.categoryId;
  return where;
}

function buildOrderBy(sort: ArticleSort | undefined): Prisma.ArticleOrderByWithRelationInput[] {
  switch (sort) {
    case "updated-asc":
      return [{ updatedAt: "asc" }];
    case "title-asc":
      return [{ title: "asc" }];
    case "title-desc":
      return [{ title: "desc" }];
    case "published-desc":
      return [{ publishedAt: "desc" }, { createdAt: "desc" }];
    case "created-desc":
      return [{ createdAt: "desc" }];
    case "updated-desc":
    default:
      return [{ updatedAt: "desc" }];
  }
}

const listSelect = {
  id: true,
  slug: true,
  title: true,
  status: true,
  createdAt: true,
  updatedAt: true,
  publishedAt: true,
  author: {
    select: { id: true, name: true, title: true, position: true, slug: true },
  },
  category: { select: { id: true, name: true, slug: true } },
  tags: {
    orderBy: { name: "asc" as const },
    select: { id: true, name: true, slug: true },
  },
} as const;

const detailSelect = {
  ...listSelect,
  excerpt: true,
  body: true,
  authorId: true,
  categoryId: true,
  coverUrl: true,
  coverMediaId: true,
  coverAlt: true,
  seoTitle: true,
  seoDescription: true,
} as const;

/**
 * Paginated, filterable article listing for the admin table. Default ordering
 * is most-recently-updated first.
 */
export async function listArticles(filter: ArticleListFilter): Promise<{
  articles: ArticleListItem[];
  total: number;
  page: number;
  pageSize: number;
}> {
  const page = Math.max(1, filter.page ?? 1);
  const where = buildWhere(filter);

  const [articles, total] = await Promise.all([
    db.article.findMany({
      where,
      orderBy: buildOrderBy(filter.sort),
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: listSelect,
    }),
    db.article.count({ where }),
  ]);

  return { articles, total, page, pageSize: PAGE_SIZE };
}

/** Full record for the editor, or null when the id doesn't exist. */
export async function getArticleAdmin(id: string): Promise<ArticleAdmin | null> {
  const article = await db.article.findUnique({
    where: { id },
    select: detailSelect,
  });
  return article ?? null;
}

/** Any-status article by slug, for the guarded admin preview. */
export async function getArticleBySlugForPreview(slug: string): Promise<ArticleAdmin | null> {
  const article = await db.article.findUnique({
    where: { slug },
    select: detailSelect,
  });
  return article ?? null;
}

/** Selectable authors — published or draft TeamMembers with a real name. */
export async function getAuthorsForSelect(): Promise<AuthorOption[]> {
  const members = await db.teamMember.findMany({
    orderBy: [{ name: "asc" }],
    select: { id: true, name: true, title: true, slug: true },
    where: { status: { in: [PublishStatus.PUBLISHED, PublishStatus.DRAFT] } },
  });
  return members.map(({ id, name, title, slug }) => ({ id, name, title, slug }));
}

/** Selectable categories (existing records only). */
export async function getCategoriesForSelect(): Promise<CategoryOption[]> {
  const categories = await db.category.findMany({
    orderBy: [{ order: "asc" }, { name: "asc" }],
    select: { id: true, name: true, slug: true },
  });
  return categories.map(({ id, name, slug }) => ({ id, name, slug }));
}

/** Selectable tags (existing records only). */
export async function getTagsForSelect(): Promise<TagOption[]> {
  const tags = await db.tag.findMany({
    orderBy: [{ name: "asc" }],
    select: { id: true, name: true, slug: true },
  });
  return tags.map(({ id, name, slug }) => ({ id, name, slug }));
}

/** Distinct categories actually in use, for the admin filter dropdown. */
export async function getCategoriesForFilter(): Promise<CategoryOption[]> {
  return getCategoriesForSelect();
}