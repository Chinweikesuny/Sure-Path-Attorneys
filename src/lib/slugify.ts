/**
 * Pure slug helpers shared by the client forms and the server actions.
 *
 * Kept free of any server-only imports so the same functions can run in the
 * browser (live slug previews) and on the server (authoritative validation).
 */

/** Slug-safe copy of the input, e.g. "Adaeze O. Chukwu" -> "adaeze-o-chukwu". */
export function slugify(input: string): string {
  return input
    .toString()
    .toLowerCase()
    .trim()
    .normalize("NFKD")
    // Strip combining diacritical marks (é -> e) before the allowlist.
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/[\s_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Fallback slug when the input produces nothing (e.g. entirely symbols). */
export const SLUG_FALLBACK = "profile";

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Whether a manually supplied slug is syntactically valid. */
export function isValidSlug(slug: string): boolean {
  return SLUG_PATTERN.test(slug) && slug.length <= 200;
}