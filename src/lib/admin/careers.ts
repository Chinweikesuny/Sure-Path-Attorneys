import "server-only";
import { db } from "@/lib/db";
import { JobStatus, type Prisma } from "@prisma/client";

/**
 * Admin careers query layer.
 *
 * Read paths for the Careers CMS. Mutations live in `careers-actions.ts`;
 * the public site continues to use `lib/queries/careers.ts` so the two
 * surfaces stay decoupled (admin may look at any status, the public site
 * only PUBLISHED).
 */

export type JobListItem = {
  id: string;
  slug: string;
  title: string;
  department: string | null;
  location: string | null;
  type: string;
  status: JobStatus;
  applicationCount: number;
  createdAt: Date;
  updatedAt: Date;
  publishedAt: Date | null;
};

export type JobAdmin = JobListItem & {
  summary: string;
  description: string;
  requirements: string[];
  seoTitle: string | null;
  seoDescription: string | null;
};

export type JobSort =
  | "updated-desc"
  | "updated-asc"
  | "created-desc"
  | "title-asc"
  | "title-desc"
  | "published-desc";

export type JobListFilter = {
  q?: string;
  status?: JobStatus;
  type?: string;
  sort?: JobSort;
  page?: number;
};

const PAGE_SIZE = 50;

function buildWhere(filter: JobListFilter): Prisma.JobWhereInput {
  const query = filter.q?.trim();
  const where: Prisma.JobWhereInput = {};
  if (query) {
    where.OR = [
      { title: { contains: query, mode: "insensitive" } },
      { slug: { contains: query, mode: "insensitive" } },
      { department: { contains: query, mode: "insensitive" } },
      { location: { contains: query, mode: "insensitive" } },
      { summary: { contains: query, mode: "insensitive" } },
    ];
  }
  if (filter.status) where.status = filter.status;
  if (filter.type) where.type = filter.type as Prisma.EnumJobTypeFilter["equals"];
  return where;
}

function buildOrderBy(sort: JobSort | undefined): Prisma.JobOrderByWithRelationInput[] {
  switch (sort) {
    case "updated-asc":
      return [{ updatedAt: "asc" }];
    case "title-asc":
      return [{ title: "asc" }];
    case "title-desc":
      return [{ title: "desc" }];
    case "published-desc":
      return [{ publishedAt: "desc" }, { createdAt: "desc" }];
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
  title: true,
  department: true,
  location: true,
  type: true,
  status: true,
  createdAt: true,
  updatedAt: true,
  publishedAt: true,
  _count: { select: { applications: true } },
} as const;

const detailSelect = {
  id: true,
  slug: true,
  title: true,
  department: true,
  location: true,
  type: true,
  summary: true,
  description: true,
  requirements: true,
  status: true,
  createdAt: true,
  updatedAt: true,
  publishedAt: true,
  seoTitle: true,
  seoDescription: true,
  _count: { select: { applications: true } },
} as const;

function toListItem(row: {
  id: string;
  slug: string;
  title: string;
  department: string | null;
  location: string | null;
  type: string;
  status: JobStatus;
  createdAt: Date;
  updatedAt: Date;
  publishedAt: Date | null;
  _count: { applications: number };
}): JobListItem {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    department: row.department,
    location: row.location,
    type: row.type,
    status: row.status,
    applicationCount: row._count.applications,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    publishedAt: row.publishedAt,
  };
}

/** Paginated, filterable job listing for the admin table. */
export async function listJobs(
  filter: JobListFilter,
): Promise<{ jobs: JobListItem[]; total: number; page: number; pageSize: number }> {
  const page = Math.max(1, filter.page ?? 1);
  const where = buildWhere(filter);

  const [rows, total] = await Promise.all([
    db.job.findMany({
      where,
      orderBy: buildOrderBy(filter.sort),
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: listSelect,
    }),
    db.job.count({ where }),
  ]);

  return { jobs: rows.map(toListItem), total, page, pageSize: PAGE_SIZE };
}

/** Full record for the editor, or null when the id doesn't exist. */
export async function getJobAdmin(id: string): Promise<JobAdmin | null> {
  const row = await db.job.findUnique({
    where: { id },
    select: detailSelect,
  });
  if (!row) return null;
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    department: row.department,
    location: row.location,
    type: row.type,
    summary: row.summary,
    description: row.description,
    requirements: row.requirements,
    status: row.status,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    publishedAt: row.publishedAt,
    seoTitle: row.seoTitle,
    seoDescription: row.seoDescription,
    applicationCount: row._count.applications,
  };
}

/** Any-status job by slug, for the guarded admin preview. */
export async function getJobBySlugForPreview(slug: string): Promise<JobAdmin | null> {
  const row = await db.job.findUnique({
    where: { slug },
    select: detailSelect,
  });
  if (!row) return null;
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    department: row.department,
    location: row.location,
    type: row.type,
    summary: row.summary,
    description: row.description,
    requirements: row.requirements,
    status: row.status,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    publishedAt: row.publishedAt,
    seoTitle: row.seoTitle,
    seoDescription: row.seoDescription,
    applicationCount: row._count.applications,
  };
}
