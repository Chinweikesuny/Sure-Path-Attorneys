import "server-only";
import type { StaticImageData } from "next/image";
import { db } from "@/lib/db";
import { getSiteSettings } from "@/lib/site-settings";
import { heroSlides, type HeroSlide } from "@/components/home/hero-slides";
import { type HeroPosition } from "@/lib/home/hero-positions";

/**
 * Homepage hero resolution (Phase 29).
 *
 * The five default slides and their images are permanent editorial content.
 * An administrator may override the *image* of any slide (per-position) from
 * the media library. Resolution is server-side and DB-backed: each override's
 * Media row is loaded fresh per request, so selecting, replacing or deleting a
 * library asset is always reflected on the public site without any deploy.
 *
 * Invariants:
 *   - Slide count, ordering, copy and animations are untouched by overrides —
 *     only the image (and its alt) may differ.
 *   - A missing/private/now-invalid Media row degrades to the default image
 *     for that position; a malformed overrides column is handled upstream by
 *     `getSiteSettings` and surfaces here as "no overrides".
 *   - No override = the exact current hero, byte-for-byte.
 */

export type HeroImageSource = StaticImageData | string;

export type ResolvedHeroSlide = Omit<HeroSlide, "image"> & {
  image: HeroImageSource;
};

/**
 * The effective hero slides for the current request. Overridden slides render
 * the library asset's stable public URL; default slides keep the bundled image.
 */
export async function resolveHeroSlides(): Promise<ResolvedHeroSlide[]> {
  const settings = await getSiteSettings();
  const overrides = settings.heroImageOverrides;

  if (overrides.length === 0) {
    return heroSlides;
  }

  const mediaById = await loadMediaByIds(overrides.map((override) => override.mediaId));
  const overrideByPosition = new Map(overrides.map((override) => [override.position, override]));

  return heroSlides.map((slide) => {
    const position = slide.id as HeroPosition;
    const override = overrideByPosition.get(position);
    const media = override ? mediaById.get(override.mediaId) : undefined;
    if (!override || !media) return slide;
    return {
      ...slide,
      image: media.url,
      alt: media.alt ?? slide.alt,
      // A library asset is chosen with its own composition in mind; the
      // per-slide object-position utilities are tuned for the bundled photos.
      position: "object-center",
    };
  });
}

async function loadMediaByIds(ids: string[]): Promise<Map<string, { url: string; alt: string | null }>> {
  const uniqueIds = [...new Set(ids)];
  if (uniqueIds.length === 0) return new Map();

  const rows = await db.media.findMany({
    where: { id: { in: uniqueIds } },
    select: { id: true, url: true, alt: true },
  });
  return new Map(rows.map((row) => [row.id, row]));
}