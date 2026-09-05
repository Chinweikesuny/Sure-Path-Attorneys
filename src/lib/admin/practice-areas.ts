import "server-only";
import { db } from "@/lib/db";
import { PublishStatus, type Prisma } from "@prisma/client";

/**
 * Admin practice-areas query layer.
 *
 * Read paths for the Practice Areas CMS. Mutations live in
 * `practice-area-actions.ts`; the public site continues to use
 * `lib/queries/practice-areas.ts` so the two surfaces stay decoupled (admin
 * may look at any status, the public site only PUBLISHED).
 */

export type PracticeAreaListItem = {
  id: string;
  slug: string;
  name: string;
  status: PublishStatus;
  order: number;
  provisional: boolean;
  /** Number of team profiles currently tagged with this area. */
  memberCount: number;
  createdAt: Date;
  updatedAt: Date;
};

export type PracticeAreaAdmin = PracticeAreaListItem & {
  summary: string;
  description: string;
  services: string[];
  approach: string;
  seoTitle: string | null;
  seoDescription: string | null;
};

export type PracticeAreaSort =
  | "updated-desc"
  | "updated-asc"
  | "created-desc"
  | "name-asc"
  | "name-desc"
  | "order-asc";

export type PracticeAreaListFilter = {
  q?: string;
  status?: PublishStatus;
  sort?: PracticeAreaSort;
  page?: number;
};

const PAGE_SIZE = 50;

function buildWhere(filter: PracticeAreaListFilter): Prisma.PracticeAreaWhereInput {
  const query = filter.q?.trim();
  const where: Prisma.PracticeAreaWhereInput = {};
  if (query) {
    where.OR = [
      { name: { contains: query, mode: "insensitive" } },
      { slug: { contains: query, mode: "insensitive" } },
      { summary: { contains: query, mode: "insensitive" } },
    ];
  }
  if (filter.status) where.status = filter.status;
  return where;
}

function buildOrderBy(sort: PracticeAreaSort | undefined): Prisma.PracticeAreaOrderByWithRelationInput[] {
  switch (sort) {
    case "updated-asc":
      return [{ updatedAt: "asc" }];
    case "name-asc":
      return [{ name: "asc" }];
    case "name-desc":
      return [{ name: "desc" }];
    case "order-asc":
      return [{ order: "asc" }, { name: "asc" }];
    case "created-desc":
      return [{ createdAt: "desc" }];
    case "updated-desc":
    default:
      return [{ updatedAt: "desc" }];
  }
}

const listSelect = {
  id: true,
  slug: true,
  name: true,
  status: true,
  order: true,
  provisional: true,
  createdAt: true,
  updatedAt: true,
  _count: { select: { members: true } },
} as const;

const detailSelect = {
  ...listSelect,
  summary: true,
  description: true,
  services: true,
  approach: true,
  seoTitle: true,
  seoDescription: true,
} as const;

type PracticeAreaRow = {
  id: string;
  slug: string;
  name: string;
  status: PublishStatus;
  order: number;
  provisional: boolean;
  createdAt: Date;
  updatedAt: Date;
  _count: { members: number };
};

function toListItem(row: PracticeAreaRow): PracticeAreaListItem {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    status: row.status,
    order: row.order,
    provisional: row.provisional,
    memberCount: row._count.members,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/** Paginated, filterable practice-area listing for the admin table. */
export async function listPracticeAreas(
  filter: PracticeAreaListFilter,
): Promise<{
  areas: PracticeAreaListItem[];
  total: number;
  page: number;
  pageSize: number;
}> {
  const page = Math.max(1, filter.page ?? 1);
  const where = buildWhere(filter);

  const [rows, total] = await Promise.all([
    db.practiceArea.findMany({
      where,
      orderBy: buildOrderBy(filter.sort),
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: listSelect,
    }),
    db.practiceArea.count({ where }),
  ]);

  return { areas: rows.map(toListItem), total, page, pageSize: PAGE_SIZE };
}

/** Full record for the editor, or null when the id doesn't exist. */
export async function getPracticeAreaAdmin(id: string): Promise<PracticeAreaAdmin | null> {
  const row = await db.practiceArea.findUnique({
    where: { id },
    select: detailSelect,
  });
  if (!row) return null;
  return {
    ...toListItem(row),
    summary: row.summary,
    description: row.description,
    services: row.services,
    approach: row.approach,
    seoTitle: row.seoTitle,
    seoDescription: row.seoDescription,
  };
}

/** Any-status practice area by slug, for the guarded admin preview. */
export async function getPracticeAreaBySlugForPreview(
  slug: string,
): Promise<PracticeAreaAdmin | null> {
  const row = await db.practiceArea.findUnique({
    where: { slug },
    select: detailSelect,
  });
  if (!row) return null;
  return {
    ...toListItem(row),
    summary: row.summary,
    description: row.description,
    services: row.services,
    approach: row.approach,
    seoTitle: row.seoTitle,
    seoDescription: row.seoDescription,
  };
}