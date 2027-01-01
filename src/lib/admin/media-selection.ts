import { db } from "@/lib/db";
import { MediaVisibility, type MediaKind } from "@prisma/client";
import {
  MEDIA_PLACEMENTS,
  placementAllowedKinds,
  type PlacementKind,
} from "@/lib/admin/media-placement";

/**
 * Phase 22 — placement media resolution.
 *
 * The server-side authority that turns a client-supplied Media id into a
 * persisted FK + derived render URL for an Article cover or TeamMember photo.
 * Re-validated against the DATABASE on every save — the client can never
 * influence kind/visibility/mime rules or substitute a canonical URL. The
 * MONTHLY_REPORT placement stays out of scope by design (reports keep their
 * own private / PDF handling in `report-actions.ts`).
 */

export type PlacementMedia = {
  id: string;
  kind: MediaKind;
  url: string;
  alt: string | null;
};

export type PlacementResolution =
  | { ok: true; media: PlacementMedia }
  | { ok: false; error: string };

function isImageMime(mimeType: string | null): boolean {
  return mimeType?.toLowerCase().startsWith("image/") ?? false;
}

/** Validate + resolve a Media row for a placement. Returns field-agnostic errors. */
export async function resolvePlacementMedia(
  placement: PlacementKind,
  mediaId: string | null | undefined,
): Promise<PlacementResolution> {
  if (!mediaId) {
    return { ok: false, error: "Choose an image from the media library." };
  }

  const media = await db.media.findUnique({
    where: { id: mediaId },
    select: {
      id: true,
      kind: true,
      visibility: true,
      mimeType: true,
      url: true,
      alt: true,
    },
  });
  if (!media) {
    return { ok: false, error: "The selected asset no longer exists." };
  }

  const rule = MEDIA_PLACEMENTS[placement];
  if (!placementAllowedKinds(placement).includes(media.kind)) {
    return {
      ok: false,
      error: `That asset is not an allowed ${rule.label.toLowerCase()}. Choose an image from the media library.`,
    };
  }
  if (rule.requireImage && !isImageMime(media.mimeType)) {
    return { ok: false, error: "That asset is not an image." };
  }
  if (rule.visibilityFilter === "public" && media.visibility !== MediaVisibility.PUBLIC) {
    return {
      ok: false,
      error: "Private assets cannot be used here — choose a public image.",
    };
  }
  if (rule.requirePdf && media.mimeType?.toLowerCase() !== "application/pdf") {
    return { ok: false, error: "That asset is not a PDF." };
  }
  if (!media.url) {
    return { ok: false, error: "That asset has no URL and cannot be used here." };
  }

  return {
    ok: true,
    media: { id: media.id, kind: media.kind, url: media.url, alt: media.alt },
  };
}