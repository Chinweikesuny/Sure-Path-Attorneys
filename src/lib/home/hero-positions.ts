/**
 * Homepage hero override positions.
 *
 * Each position is the stable id of one default hero slide. The default slides
 * are the permanent content of the landing page; an override may replace the
 * *image* of a position, never its copy or ordering. Keeping the position ids
 * in a pure module (no images, no server-only) lets the public resolver, the
 * admin form validation and the unit tests share one source of truth.
 */

export const HERO_POSITIONS = [
  "corporate-commercial",
  "dispute-resolution",
  "regulatory-government",
  "technology-innovation",
  "strategic-advisory",
] as const;

export type HeroPosition = (typeof HERO_POSITIONS)[number];

/** Narrowing guard for untrusted input (form fields, stored JSON). */
export function isHeroPosition(value: string): value is HeroPosition {
  return (HERO_POSITIONS as readonly string[]).includes(value);
}