/**
 * Shared tag editor contract between the client form and the server actions.
 *
 * Deliberately a plain, serialisable DTO: the client form reads/writes these
 * values through FormData and the server actions are the only writers to the
 * database. No Prisma model instances ever cross the client boundary.
 */

/** The editable shape of a tag as presented by the editor. */
export type TagDraft = {
  /** Present when editing an existing record. */
  id?: string;
  name: string;
  slug: string;
};

/** Per-field validation messages, keyed by the form input's `name`. */
export type TagFormFieldErrors = {
  name?: string;
  slug?: string;
};

/** Result returned by the tag server actions to the client form. */
export type TagFormState = {
  ok?: boolean;
  /** General (non-field) error, surfaced at the top of the form. */
  error?: string;
  fieldErrors?: TagFormFieldErrors;
};