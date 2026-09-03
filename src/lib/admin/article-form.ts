import type { PublishStatus } from "@prisma/client";

/**
 * Shared article-editor contract between the client form and the server
 * actions. Deliberately a plain, serialisable DTO: the client form reads and
 * writes these values through FormData and the server actions are the only
 * writers to the database. No Prisma model instances ever cross the client
 * boundary.
 */

/** The editable shape of an article as presented by the editor. */
export type ArticleDraft = {
  /** Present when editing an existing record. */
  id?: string;
  title: string;
  slug: string;
  excerpt: string;
  /** Markdown source. Rendered at request time (sanitized) on the public site. */
  body: string;
  authorId: string;
  categoryId: string;
  tagIds: string[];
  featured?: boolean;
  status: PublishStatus;
  coverUrl: string | null;
  coverAlt: string | null;
  seoTitle: string | null;
  seoDescription: string | null;
};

/** Per-field validation messages, keyed by the form input's `name`. */
export type ArticleFormFieldErrors = {
  title?: string;
  slug?: string;
  excerpt?: string;
  body?: string;
  authorId?: string;
  categoryId?: string;
  tagIds?: string;
  coverUrl?: string;
  status?: string;
};

/** Result returned by the article server actions to the client form. */
export type ArticleFormState = {
  ok?: boolean;
  /** General (non-field) error, surfaced at the top of the form. */
  error?: string;
  fieldErrors?: ArticleFormFieldErrors;
};

/** A selectable author (existing TeamMember). */
export type AuthorOption = { id: string; name: string; title: string; slug: string };

/** A selectable category (existing Category). */
export type CategoryOption = { id: string; name: string; slug: string };

/** A selectable tag (existing Tag). */
export type TagOption = { id: string; name: string; slug: string };