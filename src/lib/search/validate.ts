/**
 * Server-side validation for public site search inputs (Phase 17).
 *
 * All function bodies here are framework-agnostic so they can be unit-tested
 * directly with plain Node. The search route, validation and the search query
 * module share these constants so the page never invents its own limits.
 */

/** Hard cap on the length of a normalized search query. */
export const SEARCH_QUERY_MAX_LENGTH = 120;

/** Fixed server-side page size — the client can never change it. */
export const SEARCH_PAGE_SIZE = 12;

/**
 * Maximum page the server will serve. With a fixed page size of 12 this allows
 * up to 1,200 results to be paged through, which is far beyond any plausible
 * content volume on this site while still bounding OFFSET work. Requests for
 * deeper pages are clamped to this value rather than erroring.
 */
export const SEARCH_MAX_PAGE = 100;

export type SearchQueryValidation =
  | { ok: true; query: string }
  | { ok: false; reason: "empty" | "too-long"; message: string };

/**
 * Normalize user query text: trim leading/trailing whitespace and collapse runs
 * of Unicode whitespace to single spaces. Safe for any Unicode input; the `u`
 * flag makes `\s` Unicode-aware.
 */
export function normalizeSearchQuery(value: string): string {
  return value.trim().replace(/\s+/gu, " ");
}

/**
 * Validate a raw query string. Returns the normalized query when usable, or a
 * clear, user-facing (non-technical) message otherwise. Raw parser errors from
 * PostgreSQL are never surfaced here — validation stays entirely on our side.
 */
export function validateSearchQuery(
  raw: string | null | undefined,
): SearchQueryValidation {
  const query = normalizeSearchQuery(raw ?? "");
  if (query.length === 0) {
    return {
      ok: false,
      reason: "empty",
      message: "Enter a word or phrase to search the site.",
    };
  }
  if (query.length > SEARCH_QUERY_MAX_LENGTH) {
    return {
      ok: false,
      reason: "too-long",
      message: `Please keep your search to ${SEARCH_QUERY_MAX_LENGTH} characters or fewer.`,
    };
  }
  return { ok: true, query };
}

/**
 * Parse the `page` query parameter into a 1-based integer. Invalid, negative,
 * non-integer, fractional, NaN or absent values all become page 1 — the client
 * cannot trick the server into a negative OFFSET.
 */
export function parseSearchPage(
  raw: string | null | undefined,
): number {
  if (typeof raw !== "string" || raw.length === 0) return 1;
  const n = Number(raw);
  if (!Number.isFinite(n) || !Number.isInteger(n) || n < 1) return 1;
  return n;
}

/**
 * Clamp a requested page into the servable range: at least 1, no deeper than
 * the actual total page count, and never beyond `SEARCH_MAX_PAGE`.
 */
export function effectiveSearchPage(requested: number, totalPages: number): number {
  return Math.min(Math.max(requested, 1), Math.max(totalPages, 1), SEARCH_MAX_PAGE);
}