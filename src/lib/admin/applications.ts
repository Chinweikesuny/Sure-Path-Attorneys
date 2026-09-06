import "server-only";
import { db } from "@/lib/db";
import { ApplicationStatus, type Prisma } from "@prisma/client";

/**
 * Admin applications query layer.
 *
 * Read paths for the Application management surface. Mutations live in
 * `applications-actions.ts`.
 */

export type ApplicationListItem = {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  jobId: string;
  jobTitle: string;
  status: ApplicationStatus;
  createdAt: Date;
  hasCv: boolean;
};

export type ApplicationAdmin = ApplicationListItem & {
  coverLetter: string | null;
  cv: {
    id: string;
    originalFilename: string | null;
    mimeType: string | null;
    sizeBytes: number | null;
    url: string;
  } | null;
};

export type ApplicationSort = "date-desc" | "date-asc" | "name-asc" | "name-desc";

export type ApplicationListFilter = {
  jobId?: string;
  status?: ApplicationStatus;
  sort?: ApplicationSort;
  page?: number;
  q?: string;
};

const PAGE_SIZE = 50;

function buildWhere(filter: ApplicationListFilter): Prisma.JobApplicationWhereInput {
  const where: Prisma.JobApplicationWhereInput = {};
  if (filter.jobId) where.jobId = filter.jobId;
  if (filter.status) where.status = filter.status;
  const q = filter.q?.trim();
  if (q) {
    where.OR = [
      { fullName: { contains: q, mode: "insensitive" } },
      { email: { contains: q, mode: "insensitive" } },
    ];
  }
  return where;
}

function buildOrderBy(sort: ApplicationSort | undefined): Prisma.JobApplicationOrderByWithRelationInput[] {
  switch (sort) {
    case "date-asc":
      return [{ createdAt: "asc" }];
    case "name-asc":
      return [{ fullName: "asc" }];
    case "name-desc":
      return [{ fullName: "desc" }];
    case "date-desc":
    default:
      return [{ createdAt: "desc" }];
  }
}

const listSelect = {
  id: true,
  fullName: true,
  email: true,
  phone: true,
  jobId: true,
  status: true,
  createdAt: true,
  cvMediaId: true,
  job: { select: { title: true } },
} as const;

const detailSelect = {
  ...listSelect,
  coverLetter: true,
  cv: {
    select: {
      id: true,
      originalFilename: true,
      mimeType: true,
      sizeBytes: true,
      url: true,
    },
  },
} as const;

function toListItem(row: {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  jobId: string;
  status: ApplicationStatus;
  createdAt: Date;
  cvMediaId: string | null;
  job: { title: string };
}): ApplicationListItem {
  return {
    id: row.id,
    fullName: row.fullName,
    email: row.email,
    phone: row.phone,
    jobId: row.jobId,
    jobTitle: row.job.title,
    status: row.status,
    createdAt: row.createdAt,
    hasCv: Boolean(row.cvMediaId),
  };
}

/** Paginated, filterable application listing for the admin table. */
export async function listApplications(
  filter: ApplicationListFilter,
): Promise<{ applications: ApplicationListItem[]; total: number; page: number; pageSize: number }> {
  const page = Math.max(1, filter.page ?? 1);
  const where = buildWhere(filter);

  const [rows, total] = await Promise.all([
    db.jobApplication.findMany({
      where,
      orderBy: buildOrderBy(filter.sort),
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: listSelect,
    }),
    db.jobApplication.count({ where }),
  ]);

  return { applications: rows.map(toListItem), total, page, pageSize: PAGE_SIZE };
}

/** Full application record for the detail view, or null. */
export async function getApplicationAdmin(id: string): Promise<ApplicationAdmin | null> {
  const row = await db.jobApplication.findUnique({
    where: { id },
    select: detailSelect,
  });
  if (!row) return null;
  return {
    ...toListItem(row),
    coverLetter: row.coverLetter,
    cv: row.cv
      ? {
          id: row.cv.id,
          originalFilename: row.cv.originalFilename,
          mimeType: row.cv.mimeType,
          sizeBytes: row.cv.sizeBytes === null ? null : Number(row.cv.sizeBytes),
          url: row.cv.url,
        }
      : null,
  };
}

/** Jobs for the filter dropdown. */
export async function getJobsForFilter(): Promise<{ id: string; title: string }[]> {
  const jobs = await db.job.findMany({
    orderBy: [{ title: "asc" }],
    select: { id: true, title: true },
  });
  return jobs;
}
