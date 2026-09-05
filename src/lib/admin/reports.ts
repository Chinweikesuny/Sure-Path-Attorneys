import "server-only";
import { db } from "@/lib/db";
import { PublishStatus, type Prisma } from "@prisma/client";

/**
 * Admin reports query layer.
 *
 * Read paths for the Monthly Reports CMS. Mutations live in `report-actions.ts`;
 * the public site continues to use `lib/queries/reports.ts` so the two surfaces
 * stay decoupled (admin may look at any status, the public site only PUBLISHED).
 */

export type ReportListItem = {
  id: string;
  slug: string;
  title: string;
  issueLabel: string;
  status: PublishStatus;
  createdAt: Date;
  updatedAt: Date;
  publishedAt: Date | null;
  hasPdf: boolean;
  /** Phase 8 — premium gated-download edition. */
  isPremium: boolean;
  /** Phase 13 — count of download leads for the admin list. */
  leadCount: number;
};

export type ReportAdmin = ReportListItem & {
  summary: string;
  body: string;
  coverUrl: string | null;
  pdfUrl: string | null;
  pdfLabel: string | null;
  seoTitle: string | null;
  seoDescription: string | null;
  /** Phase 8 — byline / edition identity / media relations. */
  authorId: string | null;
  issueDate: Date | null;
  issueNumber: number | null;
  coverMediaId: string | null;
  pdfMediaId: string | null;
};

export type ReportSort =
  | "updated-desc"
  | "updated-asc"
  | "created-desc"
  | "title-asc"
  | "title-desc"
  | "published-desc";

export type ReportListFilter = {
  q?: string;
  status?: PublishStatus;
  sort?: ReportSort;
  page?: number;
};

const PAGE_SIZE = 50;

function buildWhere(filter: ReportListFilter): Prisma.MonthlyReportWhereInput {
  const query = filter.q?.trim();
  const where: Prisma.MonthlyReportWhereInput = {};
  if (query) {
    where.OR = [
      { title: { contains: query, mode: "insensitive" } },
      { slug: { contains: query, mode: "insensitive" } },
      { issueLabel: { contains: query, mode: "insensitive" } },
      { summary: { contains: query, mode: "insensitive" } },
    ];
  }
  if (filter.status) where.status = filter.status;
  return where;
}

function buildOrderBy(sort: ReportSort | undefined): Prisma.MonthlyReportOrderByWithRelationInput[] {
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
  issueLabel: true,
  status: true,
  createdAt: true,
  updatedAt: true,
  publishedAt: true,
  pdfUrl: true,
  pdfMediaId: true,
  isPremium: true,
  _count: { select: { downloadLeads: true } },
} as const;

const detailSelect = {
  ...listSelect,
  summary: true,
  body: true,
  coverUrl: true,
  pdfLabel: true,
  seoTitle: true,
  seoDescription: true,
  authorId: true,
  issueDate: true,
  issueNumber: true,
  coverMediaId: true,
} as const;

function toListItem(row: {
  id: string;
  slug: string;
  title: string;
  issueLabel: string;
  status: PublishStatus;
  createdAt: Date;
  updatedAt: Date;
  publishedAt: Date | null;
  pdfUrl: string | null;
  pdfMediaId: string | null;
  isPremium: boolean;
  _count: { downloadLeads: number };
}): ReportListItem {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    issueLabel: row.issueLabel,
    status: row.status,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    publishedAt: row.publishedAt,
    hasPdf: Boolean(row.pdfUrl || row.pdfMediaId),
    isPremium: row.isPremium,
    leadCount: row._count.downloadLeads,
  };
}

/** Paginated, filterable report listing for the admin table. */
export async function listReports(
  filter: ReportListFilter,
): Promise<{ reports: ReportListItem[]; total: number; page: number; pageSize: number }> {
  const page = Math.max(1, filter.page ?? 1);
  const where = buildWhere(filter);

  const [rows, total] = await Promise.all([
    db.monthlyReport.findMany({
      where,
      orderBy: buildOrderBy(filter.sort),
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: listSelect,
    }),
    db.monthlyReport.count({ where }),
  ]);

  return { reports: rows.map(toListItem), total, page, pageSize: PAGE_SIZE };
}

/** Full record for the editor, or null when the id doesn't exist. */
export async function getReportAdmin(id: string): Promise<ReportAdmin | null> {
  const row = await db.monthlyReport.findUnique({
    where: { id },
    select: detailSelect,
  });
  if (!row) return null;
  return {
    ...toListItem(row),
    summary: row.summary,
    body: row.body,
    coverUrl: row.coverUrl,
    pdfUrl: row.pdfUrl,
    pdfLabel: row.pdfLabel,
    seoTitle: row.seoTitle,
    seoDescription: row.seoDescription,
    authorId: row.authorId,
    issueDate: row.issueDate,
    issueNumber: row.issueNumber,
    coverMediaId: row.coverMediaId,
    pdfMediaId: row.pdfMediaId,
  };
}

/** Any-status report by slug, for the guarded admin preview. */
export async function getReportBySlugForPreview(slug: string): Promise<ReportAdmin | null> {
  const row = await db.monthlyReport.findUnique({
    where: { slug },
    select: detailSelect,
  });
  if (!row) return null;
  return {
    ...toListItem(row),
    summary: row.summary,
    body: row.body,
    coverUrl: row.coverUrl,
    pdfUrl: row.pdfUrl,
    pdfLabel: row.pdfLabel,
    seoTitle: row.seoTitle,
    seoDescription: row.seoDescription,
    authorId: row.authorId,
    issueDate: row.issueDate,
    issueNumber: row.issueNumber,
    coverMediaId: row.coverMediaId,
    pdfMediaId: row.pdfMediaId,
  };
}
