import type { MediaKind, MediaVisibility } from "@prisma/client";

/**
 * Phase 22 — placement taxonomy for the Media Picker.
 *
 * Purely declarative mapping between a CMS "placement" (where an asset is used)
 * and the Media kinds that are permitted there. Kept free of `server-only` and
 * the database so it is unit-testable and shared by the picker read API and the
 * content server actions (which re-validate on every save).
 *
 * The report placements (cover + PDF edition) share the same picker contract so
 * every editor uses one uniform browse-and-upload experience. Report save
 * still re-validates premium/free visibility rules in `report-actions.ts`.
 */

export type PlacementKind =
  | "article-cover"
  | "team-photo"
  | "report-cover"
  | "report-pdf"
  | "hero-image"
  | "site-logo";

export type PlacementVisibilityFilter = "public" | "any";

export type PlacementRule = {
  allowedKinds: readonly MediaKind[];
  /** Which library assets the picker may surface (default: public only). */
  visibilityFilter: PlacementVisibilityFilter;
  /** Only image assets are selectable. */
  requireImage?: boolean;
  /** Only PDF assets are selectable. */
  requirePdf?: boolean;
  /** Media kind used by the picker's inline upload. */
  uploadKind: MediaKind;
  /** Default visibility for the picker's inline upload. */
  uploadVisibility: MediaVisibility;
  label: string;
};

export const MEDIA_PLACEMENTS: Record<PlacementKind, PlacementRule> = {
  "article-cover": {
    allowedKinds: ["ARTICLE_COVER", "GENERAL_IMAGE", "IMAGE"],
    visibilityFilter: "public",
    requireImage: true,
    uploadKind: "ARTICLE_COVER",
    uploadVisibility: "PUBLIC",
    label: "Cover image",
  },
  "team-photo": {
    allowedKinds: ["TEAM_PHOTO", "GENERAL_IMAGE", "IMAGE"],
    visibilityFilter: "public",
    requireImage: true,
    uploadKind: "TEAM_PHOTO",
    uploadVisibility: "PUBLIC",
    label: "Profile photo",
  },
  "report-cover": {
    // Broad browse: a report cover may be any public image already in the
    // library regardless of the kind it was uploaded under, so admins select
    // existing library files instead of re-uploading copies. New picker
    // uploads are written as GENERAL_IMAGE — MONTHLY_REPORT is a PDF-only
    // upload category, so an image cannot be staged under it.
    allowedKinds: [
      "MONTHLY_REPORT",
      "GENERAL_IMAGE",
      "IMAGE",
      "ARTICLE_COVER",
      "TEAM_PHOTO",
    ],
    visibilityFilter: "public",
    requireImage: true,
    uploadKind: "GENERAL_IMAGE",
    uploadVisibility: "PUBLIC",
    label: "Cover image",
  },
  "report-pdf": {
    // PDFs only ever exist as MONTHLY_REPORT or CV assets, and CVs are private
    // job-application résumés that must never be surfaced — so this placement
    // browses MONTHLY_REPORT only, across both visibilities (the premium/free
    // match is enforced at save time).
    allowedKinds: ["MONTHLY_REPORT"],
    visibilityFilter: "any",
    requirePdf: true,
    uploadKind: "MONTHLY_REPORT",
    uploadVisibility: "PUBLIC",
    label: "PDF edition",
  },
  "hero-image": {
    allowedKinds: ["GENERAL_IMAGE", "IMAGE", "ARTICLE_COVER", "TEAM_PHOTO"],
    visibilityFilter: "public",
    requireImage: true,
    uploadKind: "GENERAL_IMAGE",
    uploadVisibility: "PUBLIC",
    label: "Hero cover image",
  },
  "site-logo": {
    allowedKinds: ["GENERAL_IMAGE", "IMAGE", "ARTICLE_COVER", "TEAM_PHOTO"],
    visibilityFilter: "public",
    requireImage: true,
    uploadKind: "GENERAL_IMAGE",
    uploadVisibility: "PUBLIC",
    label: "Site logo",
  },
};

/** Narrowing guard for untrusted input (query params, form fields). */
export function isPlacementKind(value: string): value is PlacementKind {
  return (Object.keys(MEDIA_PLACEMENTS) as string[]).includes(value);
}

export function placementAllowedKinds(placement: PlacementKind): MediaKind[] {
  return [...MEDIA_PLACEMENTS[placement].allowedKinds];
}

export function placementLabel(placement: PlacementKind): string {
  return MEDIA_PLACEMENTS[placement].label;
}

export function placementUploadTarget(placement: PlacementKind): {
  kind: MediaKind;
  visibility: MediaVisibility;
} {
  return {
    kind: MEDIA_PLACEMENTS[placement].uploadKind,
    visibility: MEDIA_PLACEMENTS[placement].uploadVisibility,
  };
}