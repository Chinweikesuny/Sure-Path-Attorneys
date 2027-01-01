import { MediaVisibility, type Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import {
  MEDIA_PLACEMENTS,
  placementAllowedKinds,
  type PlacementKind,
} from "@/lib/admin/media-placement";

/**
 * Phase 22 — media picker read API.
 *
 * Server-side query backing the admin Media Picker (GET /api/admin/media).
 *
 * Contract (approved scope):
 *   - Visibility and MIME filters are driven by the placement rule
 *     (`visibilityFilter`/`requireImage`/`requirePdf`) in `media-placement.ts`.
 *     The client cannot pass arbitrary kind/visibility filters.
 *   - The server maps `placement` to the allowed Media kinds; assets outside
 *     the placement's kinds are never returned.
 *   - No object keys, no signed URLs — only stable render URLs.
 *   - Bounded page size (24); the list is ordered newest-first.
 *
 * Selection is still re-validated against the DB on every save by
 * `resolvePlacementMedia` in `media-selection.ts`; this query is a convenience
 * read and never the authority.
 */

export type MediaPickerItem = {
  id: string;
  title: string | null;
  alt: string | null;
  originalFilename: string | null;
  kind: string;
  visibility: string;
  url: string;
  mimeType: string | null;
  width: number | null;
  height: number | null;
  sizeBytes: number | null;
  updatedAt: Date;
};

export type MediaPickerParams = {
  placement: PlacementKind;
  q?: string;
  page?: number;
};

export const PICKER_PAGE_SIZE = 24;

const pickerSelect = {
  id: true,
  title: true,
  alt: true,
  originalFilename: true,
  kind: true,
  visibility: true,
  url: true,
  mimeType: true,
  width: true,
  height: true,
  sizeBytes: true,
  updatedAt: true,
} as const;

export async function listPickableMedia(
  params: MediaPickerParams,
): Promise<{
  items: MediaPickerItem[];
  total: number;
  page: number;
  pageSize: number;
}> {
  const rule = MEDIA_PLACEMENTS[params.placement];
  const query = params.q?.trim().slice(0, 200);

  const where: Prisma.MediaWhereInput = {
    kind: { in: placementAllowedKinds(params.placement) },
    documents: { none: { matterId: { not: null } } },
    ...(rule.visibilityFilter === "public" ? { visibility: MediaVisibility.PUBLIC } : {}),
    ...(query
      ? {
          OR: [
            { title: { contains: query, mode: "insensitive" } },
            { alt: { contains: query, mode: "insensitive" } },
            { originalFilename: { contains: query, mode: "insensitive" } },
          ],
        }
      : {}),
    ...(rule.requireImage ? { mimeType: { startsWith: "image/" } } : {}),
    ...(rule.requirePdf ? { mimeType: "application/pdf" } : {}),
  };

  const page = Math.max(1, params.page ?? 1);

  const [rows, total] = await Promise.all([
    db.media.findMany({
      where,
      orderBy: [{ updatedAt: "desc" }],
      skip: (page - 1) * PICKER_PAGE_SIZE,
      take: PICKER_PAGE_SIZE,
      select: pickerSelect,
    }),
    db.media.count({ where }),
  ]);

  const items = rows.map((row) => ({
    ...row,
    sizeBytes: row.sizeBytes === null ? null : Number(row.sizeBytes),
  }));

  return { items, total, page, pageSize: PICKER_PAGE_SIZE };
}

/**
 * Resolve an existing FK into a picker item so editors can render the current
 * selection (and its thumbnail) before the user makes any change. Unlike the
 * list query this does not filter by eligibility: a row that has since become
 * private or changed kind is still displayed, and the save path re-validates it.
 */
export async function getPickerItem(id: string): Promise<MediaPickerItem | null> {
  const row = await db.media.findFirst({
    where: { id, documents: { none: { matterId: { not: null } } } },
    select: pickerSelect,
  });
  if (!row) return null;
  return {
    ...row,
    sizeBytes: row.sizeBytes === null ? null : Number(row.sizeBytes),
  };
}