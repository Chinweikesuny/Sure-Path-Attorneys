import { db } from "@/lib/db";
import { resolvePlacementMedia } from "@/lib/admin/media-selection";
import type { PlacementKind } from "@/lib/admin/media-placement";

/**
 * Phase 22 — legacy/select/clear resolution for CMS image placements (article
 * covers, team photos). Shared by the insights/team server actions and pinned
 * by the Node tests.
 *
 * The editor submits an explicit intent (`preserve | select | clear`) plus the
 * picked media id and any legacy image URL:
 *
 *   select    – re-validate the media against the DB (kind, visibility, MIME)
 *               and derive the URL from the Media row. Never trusts the client.
 *   clear     – drop both the FK and the URL.
 *   preserve  – an existing FK keeps the DB relationship (the client legacy URL
 *               is ignored); otherwise the submitted legacy URL text is kept
 *               with the FK staying null. This is the migration path for rows
 *               that predate the Media library.
 */
export type MediaIntentMode = "preserve" | "select" | "clear";

export type MediaIntent = {
  mode: MediaIntentMode;
  /** Media id submitted by the picker (only meaningful for "select"). */
  mediaId: string | null;
  /** Legacy raw image URL (respect "preserve"/"clear" fallback path). */
  legacyUrl: string | null;
};

export type MediaResolution =
  | { ok: true; mediaId: string | null; url: string | null }
  | { ok: false; error: string };

export async function resolveMediaIntent(
  placement: PlacementKind,
  intent: MediaIntent,
  existingMediaId: string | null,
): Promise<MediaResolution> {
  if (intent.mode === "select") {
    const resolution = await resolvePlacementMedia(placement, intent.mediaId);
    if (!resolution.ok) return { ok: false, error: resolution.error };
    return { ok: true, mediaId: resolution.media.id, url: resolution.media.url };
  }

  if (intent.mode === "clear") {
    return { ok: true, mediaId: null, url: null };
  }

  // preserve
  if (existingMediaId) {
    const row = await db.media.findUnique({
      where: { id: existingMediaId },
      select: { id: true, url: true },
    });
    if (row) {
      return { ok: true, mediaId: row.id, url: row.url };
    }
  }
  return { ok: true, mediaId: null, url: intent.legacyUrl };
}

/** Narrowing helper for untrusted form input. */
export function isMediaIntentMode(value: string): value is MediaIntentMode {
  return value === "preserve" || value === "select" || value === "clear";
}