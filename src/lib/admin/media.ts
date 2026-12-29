import "server-only";
import { db } from "@/lib/db";
import { MediaKind, MediaVisibility, type Prisma } from "@prisma/client";
import { placementAllowedKinds } from "@/lib/admin/media-placement";

/**
 * Admin media query layer.
 *
 * Read paths for the Media Library. Mutations live in `media-actions.ts`;
 * uploads stream through the authenticated `/api/admin/media` route handler.
 */

export type MediaListItem = {
  id: string;
  kind: MediaKind;
  visibility: MediaVisibility;
  title: string | null;
  alt: string | null;
  originalFilename: string | null;
  mimeType: string | null;
  sizeBytes: number | null;
  objectKey: string | null;
  url: string;
  createdAt: Date;
  updatedAt: Date;
  width: number | null;
  height: number | null;
};

export type MediaSort =
  | "updated-desc"
  | "updated-asc"
  | "created-desc"
  | "title-asc"
  | "size-desc";

export type MediaListFilter = {
  q?: string;
  kind?: MediaKind;
  visibility?: MediaVisibility;
  sort?: MediaSort;
  page?: number;
};

const PAGE_SIZE = 50;

function buildWhere(filter: MediaListFilter): Prisma.MediaWhereInput {
  const query = filter.q?.trim();
  const where: Prisma.MediaWhereInput = {
    documents: { none: { matterId: { not: null } } },
  };
  if (query) {
    where.OR = [
      { title: { contains: query, mode: "insensitive" } },
      { alt: { contains: query, mode: "insensitive" } },
      { originalFilename: { contains: query, mode: "insensitive" } },
    ];
  }
  if (filter.kind) where.kind = filter.kind;
  if (filter.visibility) where.visibility = filter.visibility;
  return where;
}

function buildOrderBy(sort: MediaSort | undefined): Prisma.MediaOrderByWithRelationInput[] {
  switch (sort) {
    case "updated-asc":
      return [{ updatedAt: "asc" }];
    case "created-desc":
      return [{ createdAt: "desc" }];
    case "title-asc":
      return [{ title: "asc" }, { updatedAt: "desc" }];
    case "size-desc":
      return [{ sizeBytes: "desc" }];
    case "updated-desc":
    default:
      return [{ updatedAt: "desc" }];
  }
}

const listSelect = {
  id: true,
  kind: true,
  visibility: true,
  title: true,
  alt: true,
  originalFilename: true,
  mimeType: true,
  sizeBytes: true,
  objectKey: true,
  url: true,
  createdAt: true,
  updatedAt: true,
  width: true,
  height: true,
} as const;

const detailSelect = {
  ...listSelect,
  description: true,
  uploadedBy: { select: { id: true, name: true } },
} as const;

export type MediaDetail = MediaListItem & {
  description: string | null;
  uploadedBy: { id: string; name: string } | null;
};

/** Paginated, filterable media listing for the admin table. */
export async function listMedia(filter: MediaListFilter): Promise<{
  items: MediaListItem[];
  total: number;
  page: number;
  pageSize: number;
}> {
  const page = Math.max(1, filter.page ?? 1);
  const where = buildWhere(filter);

  const [rows, total] = await Promise.all([
    db.media.findMany({
      where,
      orderBy: buildOrderBy(filter.sort),
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: listSelect,
    }),
    db.media.count({ where }),
  ]);

  const items = rows.map((row) => ({
    ...row,
    sizeBytes: row.sizeBytes === null ? null : Number(row.sizeBytes),
  }));

  return { items, total, page, pageSize: PAGE_SIZE };
}

/** Full record for the detail/editor page, or null when absent. */
export async function getMediaAdmin(id: string): Promise<MediaDetail | null> {
  const row = await db.media.findFirst({
    where: { id, documents: { none: { matterId: { not: null } } } },
    select: detailSelect,
  });
  if (!row) return null;
  return {
    ...row,
    sizeBytes: row.sizeBytes === null ? null : Number(row.sizeBytes),
  };
}

/** Media kinds that may still be referenced by live content (for filters). */
export function allMediaKinds(): MediaKind[] {
  return Object.values(MediaKind);
}

/**
 * Phase 8 — Media assets backing the report editor's unified Media Picker
 * (cover + PDF edition). Returns the same kind range the picker browsed when
 * the selection was made (see the `report-cover`/`report-pdf` placements), so
 * reopening an existing report still resolves its current selection into a
 * preview. Visibility is re-validated on save against the DB (never trusted
 * from the client), so public/private is shown only to help the editor choose
 * correctly.
 */
export async function listReportMedia(): Promise<MediaListItem[]> {
  const rows = await db.media.findMany({
    where: {
      kind: {
        in: [
          ...placementAllowedKinds("report-cover"),
          ...placementAllowedKinds("report-pdf"),
        ],
      },
      documents: { none: { matterId: { not: null } } },
    },
    orderBy: [{ updatedAt: "desc" }],
    select: listSelect,
  });
  return rows
    .filter((row) => row.objectKey !== null)
    .map((row) => ({
      ...row,
      sizeBytes: row.sizeBytes === null ? null : Number(row.sizeBytes),
    }));
}