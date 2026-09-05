import "server-only";
import { db } from "@/lib/db";
import { type Prisma } from "@prisma/client";
import { parseAuditDate } from "@/lib/admin/audit";

/**
 * Admin report-download-leads query layer.
 *
 * Read-only, Report-scoped listing of premium PDF download leads (Phase 13).
 * The model already carries everything the viewer needs (one row per download
 * event; the public `requestPremiumPdfDownload` action is the only writer).
 * Every query is constrained by `reportId` so leads are never exposed to one
 * report through another report's viewer.
 */

export const LEAD_PAGE_SIZE = 50;

export type ReportLeadSort = "date-desc" | "date-asc" | "name-asc" | "name-desc";

export type ReportLeadListItem = {
  id: string;
  name: string;
  email: string;
  organisation: string | null;
  createdAt: Date;
};

export type ReportLeadListFilter = {
  reportId: string;
  q?: string;
  sort?: ReportLeadSort;
  /** Inclusive start day, YYYY-MM-DD (UTC). Parsed by `parseAuditDate`. */
  from?: string;
  /** Inclusive end day, YYYY-MM-DD (UTC). Parsed by `parseAuditDate`. */
  to?: string;
  page?: number;
};

const LEAD_SELECT = {
  id: true,
  name: true,
  email: true,
  organisation: true,
  createdAt: true,
} satisfies Prisma.ReportDownloadLeadSelect;

function buildWhere(filter: ReportLeadListFilter): Prisma.ReportDownloadLeadWhereInput {
  const where: Prisma.ReportDownloadLeadWhereInput = { reportId: filter.reportId };

  const q = filter.q?.trim();
  if (q) {
    where.OR = [
      { name: { contains: q, mode: "insensitive" } },
      { email: { contains: q, mode: "insensitive" } },
      { organisation: { contains: q, mode: "insensitive" } },
    ];
  }

  const from = parseAuditDate(filter.from);
  const to = parseAuditDate(filter.to);
  const range: Prisma.ReportDownloadLeadWhereInput[] = [];
  if (from) range.push({ createdAt: { gte: from } });
  if (to)
    range.push({
      createdAt: {
        lte: new Date(
          Date.UTC(
            to.getUTCFullYear(),
            to.getUTCMonth(),
            to.getUTCDate(),
            23,
            59,
            59,
            999,
          ),
        ),
      },
    });
  if (range.length > 0) where.AND = range;

  return where;
}

function buildOrderBy(sort: ReportLeadSort | undefined): Prisma.ReportDownloadLeadOrderByWithRelationInput[] {
  switch (sort) {
    case "date-asc":
      return [{ createdAt: "asc" }, { id: "asc" }];
    case "name-asc":
      return [{ name: "asc" }, { createdAt: "desc" }, { id: "desc" }];
    case "name-desc":
      return [{ name: "desc" }, { createdAt: "desc" }, { id: "desc" }];
    case "date-desc":
    default:
      return [{ createdAt: "desc" }, { id: "desc" }];
  }
}

/** Paginated, report-scoped download-lead listing for the admin viewer. */
export async function listReportLeads(
  filter: ReportLeadListFilter,
): Promise<{ leads: ReportLeadListItem[]; total: number; page: number; pageSize: number }> {
  const page = Math.max(1, Math.floor(filter.page ?? 1));
  const where = buildWhere(filter);

  const [leads, total] = await Promise.all([
    db.reportDownloadLead.findMany({
      where,
      orderBy: buildOrderBy(filter.sort),
      skip: (page - 1) * LEAD_PAGE_SIZE,
      take: LEAD_PAGE_SIZE,
      select: LEAD_SELECT,
    }),
    db.reportDownloadLead.count({ where }),
  ]);

  return { leads, total, page, pageSize: LEAD_PAGE_SIZE };
}

/** Header context for the leads page; tight projection, or null. */
export async function getReportForLeads(
  reportId: string,
): Promise<{ id: string; title: string } | null> {
  return db.monthlyReport.findUnique({
    where: { id: reportId },
    select: { id: true, title: true },
  });
}