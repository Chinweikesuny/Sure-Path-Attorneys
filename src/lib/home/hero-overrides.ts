import { HERO_POSITIONS, isHeroPosition, type HeroPosition } from "@/lib/home/hero-positions";

/**
 * Homepage hero cover overrides — pure parsing + comparison helpers.
 *
 * Overrides are stored on the `SiteSetting` singleton as a single JSON column
 * (`landingPageHeroOverrides`): an ordered array of
 * `{ position, mediaId, changedAt }` entries, one per overridden slide. The
 * column is `null` when the admin has never overridden anything, and the parser
 * here is deliberately defensive — any malformed/partial value falls back to
 * the defaults rather than ever taking the public hero down.
 */

export type HeroOverride = {
  position: HeroPosition;
  mediaId: string;
  /** ISO timestamp of the last time this position's media changed. */
  changedAt: string;
};

const MAX_OVERRIDES = HERO_POSITIONS.length;

function isIsoDate(value: string): boolean {
  return Number.isFinite(Date.parse(value));
}

/**
 * Defensively parse the stored JSON column into a clean, deduplicated override
 * list. Unknown positions, empty media ids and malformed timestamps are
 * dropped. Returns an empty array for `null` / non-array input, so callers can
 * treat "no overrides" as the safe default.
 */
export function parseHeroOverrides(raw: unknown): HeroOverride[] {
  if (!Array.isArray(raw)) return [];

  const seen = new Set<HeroPosition>();
  const parsed: HeroOverride[] = [];

  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const { position, mediaId, changedAt } = item as Record<string, unknown>;
    if (typeof position !== "string" || !isHeroPosition(position)) continue;
    if (typeof mediaId !== "string" || mediaId.trim() === "") continue;
    if (typeof changedAt !== "string" || !isIsoDate(changedAt)) continue;
    if (seen.has(position)) continue;
    seen.add(position);
    parsed.push({ position, mediaId: mediaId.trim(), changedAt });
  }

  return parsed.slice(0, MAX_OVERRIDES);
}

function signature(overrides: HeroOverride[]): string {
  return JSON.stringify(
    overrides
      .slice()
      .sort((a, b) => HERO_POSITIONS.indexOf(a.position) - HERO_POSITIONS.indexOf(b.position))
      .map(({ position, mediaId }) => ({ position, mediaId })),
  );
}

/**
 * True when two override lists select the same images for the same positions,
 * ignoring the `changedAt` timestamps (a save that doesn't move any image is
 * not a change).
 */
export function sameHeroOverrides(a: HeroOverride[], b: HeroOverride[]): boolean {
  return signature(a) === signature(b);
}