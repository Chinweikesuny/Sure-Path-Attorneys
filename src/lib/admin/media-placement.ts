import type { MediaKind } from "@prisma/client";

/**
 * Phase 22 — placement taxonomy for the Media Picker.
 *
 * Purely declarative mapping between a CMS "placement" (where an asset is used)
 * and the Media kinds that are permitted there. Kept free of `server-only` and
 * the database so it is unit-testable and shared by the picker read API and the
 * content server actions (which re-validate on every save).
 *
 * Only PUBLIC image placements exist in Phase 22. Reports keep their own
 * private / PDF handling and are intentionally not part of this contract.
 */

export type PlacementKind = "article-cover" | "team-photo";

export type PlacementRule = {
  allowedKinds: readonly MediaKind[];
  requirePublic: true;
  requireImage: true;
  label: string;
};

export const MEDIA_PLACEMENTS: Record<PlacementKind, PlacementRule> = {
  "article-cover": {
    allowedKinds: ["ARTICLE_COVER", "GENERAL_IMAGE", "IMAGE"],
    requirePublic: true,
    requireImage: true,
    label: "Cover image",
  },
  "team-photo": {
    allowedKinds: ["TEAM_PHOTO", "GENERAL_IMAGE", "IMAGE"],
    requirePublic: true,
    requireImage: true,
    label: "Profile photo",
  },
};

/** Narrowing guard for untrusted input (query params, form fields). */
export function isPlacementKind(value: string): value is PlacementKind {
  return value === "article-cover" || value === "team-photo";
}

export function placementAllowedKinds(placement: PlacementKind): MediaKind[] {
  return [...MEDIA_PLACEMENTS[placement].allowedKinds];
}

export function placementLabel(placement: PlacementKind): string {
  return MEDIA_PLACEMENTS[placement].label;
}