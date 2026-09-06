import { db } from "@/lib/db";
import { Prisma } from "@prisma/client";
import {
  averageMs,
  elapsedDays,
  fillMonthSeries,
  formatDurationMs,
  monthKey,
  monthSeriesSpan,
  percentage,
  toStatusPoints,
} from "@/lib/admin/analytics-helpers";

/**
 * Read-only lead-OPS analytics (Phase 20).
 *
 * Aggregates over EXISTING tables only — no schema, no materialisation, no
 * caching. Panels are permission-derived: the caller's existing RBAC grants
 * decide which domains are queried (enquiries ENQUIRY_VIEW, applications
 * CAREER_VIEW, report leads REPORT_VIEW, subscribers NEWSLETTER_VIEW). All
 * figures are request-time count/groupBy/raw aggregates; aggregated counts
 * never carry PII.
 *
 * Pure math is kept in `analytics-helpers.ts` (shared with client UI and the
 * unit suite). This module deliberately carries no `server-only` marker so the
 * node:test harness can exercise the DB-backed aggregates (same convention as
 * `notifications/service.ts` and `queries/search.ts`); it is only ever
 * imported by server pages.
 */

export { averageMs, elapsedDays, fillMonthSeries, formatDurationMs, monthKey, monthSeriesSpan, percentage };

export type AnalyticsPermissions = {
  enquiries: boolean;
  applications: boolean;
  reports: boolean;
  newsletter: boolean;
};

export type MonthPoint = { bucket: string; count: number };

const MONTHLY_SOURCE: Record<keyof AnalyticsPermissions, string> = {
  enquiries: '"enquiries"',
  applications: '"job_applications"',
  reports: '"report_download_leads"',
  newsletter: '"subscribers"',
};

/** Monthly count series for one source table. Never empty — zero-filled months
 *  across the trailing 12 calendar months. */
async function monthlySeriesFor(
  key: keyof AnalyticsPermissions,
): Promise<MonthPoint[]> {
  const raw = await db.$queryRaw<{ bucket: Date; count: bigint | number }[]>`
    SELECT date_trunc('month', "createdAt") AS bucket, count(*) AS count
    FROM ${Prisma.raw(MONTHLY_SOURCE[key])}
    GROUP BY 1
    ORDER BY 1`;
  const { start, end } = monthSeriesSpan(12);
  return fillMonthSeries(
    raw.map((row) => ({ bucket: monthKey(row.bucket), count: Number(row.count) })),
    start,
    end,
  );
}

export type StatusPoint<Status extends string> = { status: Status; count: number };

export type AssigneeWorkloadPoint = {
  adminId: string | null;
  adminName: string | null;
  count: number;
};

const OPEN_ENQUIRY_STATUSES = ["NEW", "IN_REVIEW"] as const;

export type EnquiryAnalytics = {
  total: number;
  open: number;
  unassigned: number;
  statusDistribution: StatusPoint<string>[];
  monthlySubmissions: MonthPoint[];
  responseRate: number | null;
  closureRate: number | null;
  avgHandlingMs: number | null;
  unresolvedAgingMs: number | null;
  assigneeWorkload: AssigneeWorkloadPoint[];
};

export async function getEnquiryAnalytics(): Promise<EnquiryAnalytics> {
  const [
    total,
    open,
    unassigned,
    notSpam,
    responded,
    closed,
    statusGroups,
    openGroups,
    respondedPairs,
    unresolvedPairs,
    monthlySubmissions,
    adminNames,
  ] = await Promise.all([
    db.enquiry.count(),
    db.enquiry.count({ where: { status: { in: [...OPEN_ENQUIRY_STATUSES] } } }),
    db.enquiry.count({
      where: { status: { in: [...OPEN_ENQUIRY_STATUSES] }, assignedToId: null },
    }),
    db.enquiry.count({ where: { status: { not: "SPAM" } } }),
    db.enquiry.count({ where: { respondedAt: { not: null } } }),
    db.enquiry.count({ where: { closedAt: { not: null } } }),
    db.enquiry.groupBy({ by: ["status"], _count: { _all: true } }),
    db.enquiry.groupBy({
      by: ["assignedToId"],
      _count: { _all: true },
      where: { status: { in: [...OPEN_ENQUIRY_STATUSES] } },
    }),
    db.enquiry.findMany({
      where: { respondedAt: { not: null } },
      select: { createdAt: true, respondedAt: true },
    }),
    db.enquiry.findMany({
      where: { status: { in: [...OPEN_ENQUIRY_STATUSES] } },
      select: { createdAt: true },
    }),
    monthlySeriesFor("enquiries"),
    db.adminUser.findMany({
      where: { status: "ACTIVE" },
      select: { id: true, name: true },
    }),
  ]);

  const nameById = new Map(adminNames.map((admin) => [admin.id, admin.name]));
  const now = Date.now();

  return {
    total,
    open,
    unassigned,
    statusDistribution: toStatusPoints(statusGroups),
    monthlySubmissions,
    responseRate: percentage(responded, notSpam),
    closureRate: percentage(closed, total),
    avgHandlingMs: averageMs(
      respondedPairs.map((pair) => pair.respondedAt!.getTime() - pair.createdAt.getTime()),
    ),
    unresolvedAgingMs: averageMs(unresolvedPairs.map((pair) => now - pair.createdAt.getTime())),
    assigneeWorkload: openGroups
      .map((group) => ({
        adminId: group.assignedToId,
        adminName: group.assignedToId ? (nameById.get(group.assignedToId) ?? null) : null,
        count: group._count._all,
      }))
      .sort((a, b) => b.count - a.count),
  };
}

const SUBMITTED = "SUBMITTED";

export type ApplicationAnalytics = {
  total: number;
  pending: number;
  statusDistribution: StatusPoint<string>[];
  monthlySubmissions: MonthPoint[];
  perJob: { jobId: string; jobTitle: string; count: number }[];
  unresolvedAgingMs: number | null;
};

export async function getApplicationAnalytics(): Promise<ApplicationAnalytics> {
  const [
    total,
    pending,
    statusGroups,
    jobGroups,
    monthlySubmissions,
    pendingPairs,
    jobs,
  ] = await Promise.all([
    db.jobApplication.count(),
    db.jobApplication.count({ where: { status: SUBMITTED } }),
    db.jobApplication.groupBy({ by: ["status"], _count: { _all: true } }),
    db.jobApplication.groupBy({ by: ["jobId"], _count: { _all: true } }),
    monthlySeriesFor("applications"),
    db.jobApplication.findMany({
      where: { status: SUBMITTED },
      select: { createdAt: true },
    }),
    db.job.findMany({ select: { id: true, title: true } }),
  ]);

  const titleByJob = new Map(jobs.map((job) => [job.id, job.title]));
  const now = Date.now();

  return {
    total,
    pending,
    statusDistribution: toStatusPoints(statusGroups),
    monthlySubmissions,
    perJob: jobGroups
      .map((group) => ({
        jobId: group.jobId,
        jobTitle: titleByJob.get(group.jobId) ?? "Unknown role",
        count: group._count._all,
      }))
      .sort((a, b) => b.count - a.count),
    unresolvedAgingMs: averageMs(pendingPairs.map((pair) => now - pair.createdAt.getTime())),
  };
}

export type ReportLeadAnalytics = {
  total: number;
  uniqueEmails: number;
  reportDistribution: { reportId: string; reportTitle: string; count: number }[];
  monthlyDownloads: MonthPoint[];
};

export async function getReportLeadAnalytics(): Promise<ReportLeadAnalytics> {
  const [total, emailGroups, reportGroups, monthlyDownloads, reports] = await Promise.all([
    db.reportDownloadLead.count(),
    db.reportDownloadLead.groupBy({ by: ["email"], _count: { _all: true } }),
    db.reportDownloadLead.groupBy({ by: ["reportId"], _count: { _all: true } }),
    monthlySeriesFor("reports"),
    db.monthlyReport.findMany({ select: { id: true, title: true } }),
  ]);

  const titleByReport = new Map(reports.map((report) => [report.id, report.title]));

  return {
    total,
    uniqueEmails: emailGroups.length,
    reportDistribution: reportGroups
      .map((group) => ({
        reportId: group.reportId,
        reportTitle: titleByReport.get(group.reportId) ?? "Unknown report",
        count: group._count._all,
      }))
      .sort((a, b) => b.count - a.count),
    monthlyDownloads,
  };
}

export type SubscriberAnalytics = {
  total: number;
  statusDistribution: StatusPoint<string>[];
  monthlyGrowth: MonthPoint[];
  unsubscribeRate: number | null;
};

export async function getSubscriberAnalytics(): Promise<SubscriberAnalytics> {
  const [total, unsubscribed, statusGroups, monthlyGrowth] = await Promise.all([
    db.subscriber.count(),
    db.subscriber.count({ where: { status: "UNSUBSCRIBED" } }),
    db.subscriber.groupBy({ by: ["status"], _count: { _all: true } }),
    monthlySeriesFor("newsletter"),
  ]);

  return {
    total,
    statusDistribution: toStatusPoints(statusGroups),
    monthlyGrowth,
    unsubscribeRate: percentage(unsubscribed, total),
  };
}

export type AdminAnalytics = {
  enquiries: EnquiryAnalytics | null;
  applications: ApplicationAnalytics | null;
  reports: ReportLeadAnalytics | null;
  newsletter: SubscriberAnalytics | null;
};

/**
 * Assemble all analytics the caller may see. Domains whose permission the
 * caller lacks are absent (null) so the read surface is permission-derived.
 */
export async function getAdminAnalytics(
  permissions: AnalyticsPermissions,
): Promise<AdminAnalytics> {
  const [enquiries, applications, reports, newsletter] = await Promise.all([
    permissions.enquiries ? getEnquiryAnalytics() : Promise.resolve(null),
    permissions.applications ? getApplicationAnalytics() : Promise.resolve(null),
    permissions.reports ? getReportLeadAnalytics() : Promise.resolve(null),
    permissions.newsletter ? getSubscriberAnalytics() : Promise.resolve(null),
  ]);
  return { enquiries, applications, reports, newsletter };
}