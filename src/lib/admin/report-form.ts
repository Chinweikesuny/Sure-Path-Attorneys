import type { PublishStatus } from "@prisma/client";

/**
 * Shared report-editor contract between the client form and the server
 * actions. Deliberately a plain, serialisable DTO: the client form reads and
 * writes these values through FormData and the server actions are the only
 * writers to the database. No Prisma model instances ever cross the client
 * boundary.
 */

/** The editable shape of a report as presented by the editor. */
export type ReportDraft = {
  /** Present when editing an existing record. */
  id?: string;
  title: string;
  slug: string;
  /** e.g. "August 2026" — the edition/issue label. */
  issueLabel: string;
  summary: string;
  /** Markdown source. Rendered at request time (sanitized) on the public site. */
  body: string;
  status: PublishStatus;
  /** Phase 8 — byline / edition identity (optional, never fabricated). */
  authorId: string | null;
  issueDate: string | null;
  issueNumber: string | null;
  /** Phase 8 — premium gated-download flag. */
  isPremium: boolean;
  coverUrl: string | null;
  /** Phase 8 — Media Library relation (editor picker), optional. */
  coverMediaId: string | null;
  /** PDF is a reference to an object-storage URL, not a binary column. */
  pdfUrl: string | null;
  pdfMediaId: string | null;
  pdfLabel: string | null;
  seoTitle: string | null;
  seoDescription: string | null;
};

/** Per-field validation messages, keyed by the form input's `name`. */
export type ReportFormFieldErrors = {
  title?: string;
  slug?: string;
  issueLabel?: string;
  summary?: string;
  body?: string;
  pdfUrl?: string;
  pdfMediaId?: string;
  coverMediaId?: string;
  authorId?: string;
  issueDate?: string;
  issueNumber?: string;
  status?: string;
};

/** Result returned by the report server actions to the client form. */
export type ReportFormState = {
  ok?: boolean;
  /** General (non-field) error, surfaced at the top of the form. */
  error?: string;
  fieldErrors?: ReportFormFieldErrors;
};