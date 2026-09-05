/**
 * Shared category editor contract between the client form and the server
 * actions.
 *
 * Deliberately a plain, serialisable DTO: the client form reads/writes these
 * values through FormData and the server actions are the only writers to the
 * database. No Prisma model instances ever cross the client boundary.
 */

/** The editable shape of a category as presented by the editor. */
export type CategoryDraft = {
  /** Present when editing an existing record. */
  id?: string;
  name: string;
  slug: string;
  /** Editorial placement in the public Insights filter (lower first). */
  order: number;
};

/** Per-field validation messages, keyed by the form input's `name`. */
export type CategoryFormFieldErrors = {
  name?: string;
  slug?: string;
  order?: string;
};

/** Result returned by the category server actions to the client form. */
export type CategoryFormState = {
  ok?: boolean;
  /** General (non-field) error, surfaced at the top of the form. */
  error?: string;
  fieldErrors?: CategoryFormFieldErrors;
};