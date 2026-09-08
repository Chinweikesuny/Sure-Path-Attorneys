import type { PublishStatus } from "@prisma/client";
import type { MediaIntentMode } from "@/lib/admin/media-resolution";

/**
 * Shared article-editor contract between the client form and the server
 * actions. Deliberately a plain, serialisable DTO: the client form reads and
 * writes these values through FormData and the server actions are the only
 * writers to the database. No Prisma model instances ever cross the client
 * boundary.
 */

export type { MediaIntentMode };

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
  /**
   * Cover image state (Phase 22). `coverUrl` is the derived/legacy URL the
   * public site renders; `coverMediaId` links the Media Library row when one
   * is selected; `coverImageMode` carries the explicit preserve/select/clear
   * intent from the editor. The server re-validates selection on every save.
   */
  coverUrl: string | null;
  coverMediaId: string | null;
  coverImageMode: MediaIntentMode;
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
  coverMediaId?: string;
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