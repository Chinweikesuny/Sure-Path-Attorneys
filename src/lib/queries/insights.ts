import { PublishStatus } from "@prisma/client";
import { cache } from "react";
import { db } from "@/lib/db";

/**
 * Insights / Article query layer (DB-backed).
 *
 * Returns plain, serializable objects (not Prisma model instances) for the
 * public editorial routes. The public surface is strictly PUBLISHED-only:
 * draft/archived articles are filtered server-side everywhere, so no client
 * code can ever reach unpublished content.
 *
 * Article bodies are Markdown and rendered at request time by
 * `ArticleMarkdown` (server-side sanitized) — see `lib/ui/article-markdown`.
 */

/** Canonical public shape for an article on the /insights editorial surfaces. */
export type ArticlePublic = {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  body: string;
  coverUrl: string | null;
  coverAlt: string | null;
  publishedAt: Date | null;
  updatedAt: Date;
  seoTitle: string | null;
  seoDescription: string | null;
  author: { id: string; name: string; title: string; position: string; slug: string };
  category: { id: string; name: string; slug: string };
  tags: { id: string; name: string; slug: string }[];
};

type ArticleRow = {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  body: string;
  coverUrl: string | null;
  coverAlt: string | null;
  publishedAt: Date | null;
  updatedAt: Date;
  seoTitle: string | null;
  seoDescription: string | null;
  author: { id: string; name: string; title: string; position: string; slug: string };
  category: { id: string; name: string; slug: string };
  tags: { id: string; name: string; slug: string }[];
};

function toPublic(article: ArticleRow): ArticlePublic {
  return {
    id: article.id,
    slug: article.slug,
    title: article.title,
    excerpt: article.excerpt,
    body: article.body,
    coverUrl: article.coverUrl,
    coverAlt: article.coverAlt,
    publishedAt: article.publishedAt,
    updatedAt: article.updatedAt,
    seoTitle: article.seoTitle,
    seoDescription: article.seoDescription,
    author: article.author,
    category: article.category,
    tags: article.tags,
  };
}

/** Ordering for the editorial feeds: most recently published first. */
const ORDER_PUBLISHED = [
  { publishedAt: "desc" as const },
  { createdAt: "desc" as const },
];

const articleSelect = {
  id: true,
  slug: true,
  title: true,
  excerpt: true,
  body: true,
  coverUrl: true,
  coverAlt: true,
  publishedAt: true,
  updatedAt: true,
  seoTitle: true,
  seoDescription: true,
  author: {
    select: {
      id: true,
      name: true,
      title: true,
      position: true,
      slug: true,
    },
  },
  category: { select: { id: true, name: true, slug: true } },
  tags: {
    orderBy: { name: "asc" as const },
    select: { id: true, name: true, slug: true },
  },
} as const;

/** All published articles, most-recent first. */
export const getPublishedArticles = cache(async (): Promise<ArticlePublic[]> => {
  const articles = await db.article.findMany({
    where: { status: PublishStatus.PUBLISHED },
    orderBy: ORDER_PUBLISHED,
    select: articleSelect,
  });
  return articles.map(toPublic);
});

/** A single published article by slug, or null. */
export const getPublishedArticle = cache(
  async (slug: string): Promise<ArticlePublic | null> => {
    const article = await db.article.findFirst({
      where: { slug, status: PublishStatus.PUBLISHED },
      select: articleSelect,
    });
    return article ? toPublic(article) : null;
  },
);

/**
 * Related articles — same category first, then shared tags, then recency.
 * Never returns the current article and never returns unpublished content.
 */
export const getRelatedArticles = cache(
  async (
    current: Pick<ArticlePublic, "id" | "category" | "tags">,
    limit = 3,
  ): Promise<ArticlePublic[]> => {
  const categoryMatches = await db.article.findMany({
    where: {
      status: PublishStatus.PUBLISHED,
      id: { not: current.id },
      categoryId: current.category.id,
    },
    orderBy: ORDER_PUBLISHED,
    take: limit + 2,
    select: articleSelect,
  });

  const tagIds = current.tags.map((t) => t.id);
  let tagMatches: ArticleRow[] = [];
  if (tagIds.length > 0) {
    tagMatches = await db.article.findMany({
      where: {
        status: PublishStatus.PUBLISHED,
        id: { not: current.id },
        categoryId: { not: current.category.id },
        tags: { some: { id: { in: tagIds } } },
      },
      orderBy: ORDER_PUBLISHED,
      take: limit,
      select: articleSelect,
    });
  }

  const seen = new Set<string>();
  const combined: ArticleRow[] = [];
  for (const row of [...categoryMatches, ...tagMatches]) {
    if (!seen.has(row.id)) {
      seen.add(row.id);
      combined.push(row);
    }
  }
  // If we still fall short, backfill with the most recent published articles.
  if (combined.length < limit) {
    const backfill = await db.article.findMany({
      where: {
        status: PublishStatus.PUBLISHED,
        id: { notIn: [...seen, current.id] },
      },
      orderBy: ORDER_PUBLISHED,
      take: limit - combined.length,
      select: articleSelect,
    });
    combined.push(...backfill);
  }

  return combined.slice(0, limit).map(toPublic);
  },
);

/** All categories that have at least one published article, ordered. */
export const getPublishedCategories = cache(async (): Promise<
  { id: string; name: string; slug: string; count: number }[]
> => {
  const rows = await db.category.findMany({
    orderBy: [{ order: "asc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      slug: true,
      _count: { select: { articles: { where: { status: PublishStatus.PUBLISHED } } } },
    },
  });
  return rows
    .filter((row) => row._count.articles > 0)
    .map(({ _count, ...rest }) => ({ ...rest, count: _count.articles }));
});

/** Published articles in a category. Returns null when the category is unknown. */
export const getArticlesByCategory = cache(
  async (
    categorySlug: string,
  ): Promise<{ category: { id: string; name: string; slug: string } | null; articles: ArticlePublic[] }> => {
    const category = await db.category.findUnique({
      where: { slug: categorySlug },
      select: { id: true, name: true, slug: true },
    });
    if (!category) return { category: null, articles: [] };

    const articles = await db.article.findMany({
      where: { status: PublishStatus.PUBLISHED, categoryId: category.id },
      orderBy: ORDER_PUBLISHED,
      select: articleSelect,
    });
    return { category, articles: articles.map(toPublic) };
  },
);

/** Used by the sitemap — only ever PUBLISHED articles. */
export async function getPublishedArticleSlugs(): Promise<
  { slug: string; publishedAt: Date | null; updatedAt: Date; coverUrl: string | null }[]
> {
  const articles = await db.article.findMany({
    where: { status: PublishStatus.PUBLISHED },
    orderBy: ORDER_PUBLISHED,
    select: { slug: true, publishedAt: true, updatedAt: true, coverUrl: true },
  });
  return articles;
}