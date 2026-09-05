import type { PublishStatus } from "@prisma/client";

/**
 * Shared practice-area editor contract between the client form and the server
 * actions.
 *
 * Deliberately a plain, serialisable DTO: the client form reads/writes these
 * values through FormData and the server actions are the only writers to the
 * database. No Prisma model instances ever cross the client boundary.
 */

/** The editable shape of a practice area as presented by the editor. */
export type PracticeAreaDraft = {
  /** Present when editing an existing record. */
  id?: string;
  name: string;
  slug: string;
  summary: string;
  description: string;
  services: string[];
  approach: string;
  /** Editorial placement in the public list (lower first). */
  order: number;
  /** Marks placeholder content that awaits confirmation by the firm. */
  provisional: boolean;
  status: PublishStatus;
  seoTitle: string | null;
  seoDescription: string | null;
};

/** Per-field validation messages, keyed by the form input's `name`. */
export type PracticeAreaFormFieldErrors = {
  name?: string;
  slug?: string;
  summary?: string;
  description?: string;
  approach?: string;
  services?: string;
  order?: string;
  status?: string;
};

/** Result returned by the practice-area server actions to the client form. */
export type PracticeAreaFormState = {
  ok?: boolean;
  /** General (non-field) error, surfaced at the top of the form. */
  error?: string;
  fieldErrors?: PracticeAreaFormFieldErrors;
};