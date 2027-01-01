import { hasPermission } from "@/lib/auth/rbac";
import type { AdminRole } from "@prisma/client";
import { db } from "@/lib/db";
import { Prisma } from "@prisma/client";
import {
  diaryScopeWhere,
  matterScopeWhere,
  taskScopeWhere,
} from "@/lib/auth/legal-scope";
import type { LegalAccessContext } from "@/lib/auth/legal-access";
import { listActivityFeed } from "@/lib/analytics/activity";
import {
  type AnalyticsRangeKey,
  bucketFormat,
  bucketKeyToMs,
  changePercentage,
  getRangeDefinition,
  LAGOS_OFFSET_MS,
  lagosDayStartUtcMs,
  toIsoInstant,
  zeroFillSeries,
  type RangeDefinition,
  type Granularity,
} from "@/lib/analytics/ranges";
import {
  ACTIVITY_SERIES,
  type ActivityFeedItem,
  type ActivitySeriesKey,
  type ActivityTrend,
  type AnalyticsDashboard,
  type AnalyticsVisibility,
  type CareerIntelligence,
  type ContentIntelligence,
  type EnquiryIntelligence,
  type KpiMetric,
  type LegalOperationsIntelligence,
  type NewsletterIntelligence,
  type ReportIntelligence,
} from "@/lib/analytics/types";

/**
 * Analytics aggregation service (Phase 28 — visual intelligence dashboard).
 *
 * Read-only aggregations over EXISTING tables. No fabricated values, no
 * isolated analytics copies: every number below is derived from the same rows
 * the admin domain surfaces read (enquiries, applications, leads, subscribers,
 * articles, reports, audit). All queries are bounded by the current
 * date range and its comparison window, and heavy buckets are computed inside
 * PostgreSQL (`to_char`/`group by` in the Africa/Lagos calendar) rather than in
 * JavaScript. This module deliberately carries no `server-only` marker so the
 * DB-backed suite can pin the aggregates directly (same convention as
 * `src/lib/admin/analytics.ts`); it is only ever imported by server code and
 * API route handlers.
 */

// ---- Raw bucketing ---------------------------------------------------------

/** Per-source bucketed counts for one series, executed inside PostgreSQL. */
async function seriesRows(
  rawSql: (fmt: string, start: Date, end: Date) => Promise<{ bucket: string; count: number }[]>,
  granularity: Granularity,
  startMs: number,
  endMs: number,
): Promise<{ bucketMs: number; count: number }[]> {
  const fmt = bucketFormat(granularity);
  const rows = await rawSql(fmt, new Date(startMs), new Date(endMs));
  return rows.map((row) => ({ bucketMs: bucketKeyToMs(row.bucket, granularity), count: row.count }));
}

type TableSpec = { table: string; column: string };

const ACTIVITY_TABLE: Record<ActivitySeriesKey, TableSpec> = {
  reportDownloads: { table: "report_download_leads", column: "createdAt" },
  enquiries: { table: "enquiries", column: "createdAt" },
  applications: { table: "job_applications", column: "createdAt" },
  subscribers: { table: "subscribers", column: "createdAt" },
  contentPublished: { table: "articles", column: "publishedAt" },
};

function bucketedCountQuery(spec: TableSpec) {
  const column = `"${spec.column}"`;
  const table = `"${spec.table}"`;
  return (fmt: string, start: Date, end: Date) =>
    db.$queryRaw<{ bucket: string; count: number }[]>`
      SELECT to_char((${Prisma.raw(column)} AT TIME ZONE 'Africa/Lagos'), ${fmt}) AS bucket,
             count(*)::int AS count
      FROM ${Prisma.raw(table)}
      WHERE ${Prisma.raw(column)} >= ${start}
        AND ${Prisma.raw(column)} < ${end}
      GROUP BY 1`;
}

/** Bucketed publication series (articles + reports) merged into one series. */
async function publicationSeries(range: RangeDefinition): Promise<{ bucketMs: number; count: number }[]> {
  const [articles, reports] = await Promise.all([
    bucketedCountQuery({ table: "articles", column: "publishedAt" }),
    bucketedCountQuery({ table: "monthly_reports", column: "publishedAt" }),
  ]);
  const fmt = bucketFormat(range.granularity);
  const byMs = new Map<number, number>();
  for (const table of [articles, reports]) {
    const rows = await table(fmt, new Date(range.start), new Date(range.end));
    for (const row of rows) {
      const ms = bucketKeyToMs(row.bucket, range.granularity);
      byMs.set(ms, (byMs.get(ms) ?? 0) + row.count);
    }
  }
  return [...byMs.entries()].map(([bucketMs, count]) => ({ bucketMs, count }));
}

async function contentPublicationSeries(range: RangeDefinition): Promise<{ bucketMs: number; count: number }[]> {
  return publicationSeries(range);
}

// ---- Range bounds helper ---------------------------------------------------

function createdAtRange(from: number, to: number) {
  return { createdAt: { gte: new Date(from), lt: new Date(to) } };
}

function publishedAtRange(from: number, to: number) {
  return { publishedAt: { gte: new Date(from), lt: new Date(to) } };
}

// ---- KPI helpers -----------------------------------------------------------

const OPEN_ENQUIRY_STATUSES = ["NEW", "IN_REVIEW"] as const;

async function buildKpis(
  range: RangeDefinition,
  visibility: AnalyticsVisibility,
): Promise<KpiMetric[]> {
  const kpis: KpiMetric[] = [];

  if (visibility.reports) {
    const [current, previous, uniqueEmails] = await Promise.all([
      db.reportDownloadLead.count({ where: createdAtRange(range.start, range.end) }),
      db.reportDownloadLead.count({ where: createdAtRange(range.previousStart, range.previousEnd) }),
      db.reportDownloadLead.groupBy({
        by: ["email"],
        _count: { _all: true },
        where: createdAtRange(range.start, range.end),
      }),
    ]);
    kpis.push({
      key: "report-downloads",
      label: "Report downloads",
      value: current,
      previous,
      changePct: changePercentage(current, previous),
      hint: `${uniqueEmails.length} unique lead emails`,
    });
  }

  if (visibility.enquiries) {
    const [current, previous, open] = await Promise.all([
      db.enquiry.count({ where: createdAtRange(range.start, range.end) }),
      db.enquiry.count({ where: createdAtRange(range.previousStart, range.previousEnd) }),
      db.enquiry.count({ where: { status: { in: [...OPEN_ENQUIRY_STATUSES] } } }),
    ]);
    kpis.push({
      key: "enquiries",
      label: "Enquiries",
      value: current,
      previous,
      changePct: changePercentage(current, previous),
      hint: `${open} currently open`,
    });
  }

  if (visibility.careers) {
    const [current, previous, activeVacancies] = await Promise.all([
      db.jobApplication.count({ where: createdAtRange(range.start, range.end) }),
      db.jobApplication.count({ where: createdAtRange(range.previousStart, range.previousEnd) }),
      db.job.count({ where: { status: "PUBLISHED" } }),
    ]);
    kpis.push({
      key: "applications",
      label: "Applications",
      value: current,
      previous,
      changePct: changePercentage(current, previous),
      hint: `${activeVacancies} active vacancies`,
    });
  }

  if (visibility.newsletter) {
    const [current, previous, confirmed] = await Promise.all([
      db.subscriber.count({ where: createdAtRange(range.start, range.end) }),
      db.subscriber.count({ where: createdAtRange(range.previousStart, range.previousEnd) }),
      db.subscriber.count({ where: { status: "SUBSCRIBED" } }),
    ]);
    kpis.push({
      key: "subscribers",
      label: "New subscribers",
      value: current,
      previous,
      changePct: changePercentage(current, previous),
      hint: `${confirmed} confirmed total`,
    });
  }

  if (visibility.content) {
    const [articlesCurrent, articlesPrevious, reportsCurrent, reportsPrevious] = await Promise.all([
      db.article.count({ where: { status: "PUBLISHED", ...publishedAtRange(range.start, range.end) } }),
      db.article.count({ where: { status: "PUBLISHED", ...publishedAtRange(range.previousStart, range.previousEnd) } }),
      db.monthlyReport.count({ where: { status: "PUBLISHED", ...publishedAtRange(range.start, range.end) } }),
      db.monthlyReport.count({ where: { status: "PUBLISHED", ...publishedAtRange(range.previousStart, range.previousEnd) } }),
    ]);
    const current = articlesCurrent + reportsCurrent;
    const previous = articlesPrevious + reportsPrevious;
    kpis.push({
      key: "content-published",
      label: "Content published",
      value: current,
      previous,
      changePct: changePercentage(current, previous),
      hint: `${articlesCurrent} insights · ${reportsCurrent} reports`,
    });
  }

  return kpis;
}

// ---- Website activity timeline ---------------------------------------------

function activitySeriesVisible(visibility: AnalyticsVisibility): ActivitySeriesKey[] {
  const keys: ActivitySeriesKey[] = [];
  if (visibility.reports) keys.push("reportDownloads");
  if (visibility.enquiries) keys.push("enquiries");
  if (visibility.careers) keys.push("applications");
  if (visibility.newsletter) keys.push("subscribers");
  if (visibility.content) keys.push("contentPublished");
  return keys;
}

async function getActivityTrend(range: RangeDefinition, visibility: AnalyticsVisibility): Promise<ActivityTrend> {
  const keys = activitySeriesVisible(visibility);
  const series = ACTIVITY_SERIES.filter((item) => keys.includes(item.key));

  const queries: Promise<{ bucketMs: number; count: number }[]>[] = keys.map((key) => {
    if (key === "contentPublished") return contentPublicationSeries(range);
    const spec = ACTIVITY_TABLE[key];
    return seriesRows(bucketedCountQuery(spec), range.granularity, range.start, range.end);
  });

  const results = await Promise.all(queries);
  const byBucket = new Map<string, Record<ActivitySeriesKey, number>>();
  keys.forEach((key, index) => {
    const filled = zeroFillSeries(results[index], range.start, range.bucketCount, range.granularity);
    filled.forEach((point) => {
      const entry = byBucket.get(point.bucket) ?? { reportDownloads: 0, enquiries: 0, applications: 0, subscribers: 0, contentPublished: 0 };
      entry[key] = point.value;
      byBucket.set(point.bucket, entry);
    });
  });

  const points = [...byBucket.entries()].map(([bucket, counts]) => ({ bucket, ...counts }));

  return { granularity: range.granularity, series, points };
}

// ---- Report intelligence ----------------------------------------------------

async function getReportAnalytics(range: RangeDefinition): Promise<ReportIntelligence> {
  const fmt = bucketFormat(range.granularity);
  const [total, uniqueEmails, latest, trend, groups, allReports] = await Promise.all([
    db.reportDownloadLead.count({ where: createdAtRange(range.start, range.end) }),
    db.reportDownloadLead.groupBy({
      by: ["email"],
      _count: { _all: true },
      where: createdAtRange(range.start, range.end),
    }),
    db.reportDownloadLead.findFirst({
      where: createdAtRange(range.start, range.end),
      orderBy: { createdAt: "desc" },
      select: { createdAt: true },
    }),
    (async () => {
      const rows = await bucketedCountQuery({ table: "report_download_leads", column: "createdAt" })(
        fmt,
        new Date(range.start),
        new Date(range.end),
      );
      const points = rows.map((row) => ({ bucketMs: bucketKeyToMs(row.bucket, range.granularity), count: row.count }));
      return zeroFillSeries(points, range.start, range.bucketCount, range.granularity);
    })(),
    db.reportDownloadLead.groupBy({
      by: ["reportId"],
      _count: { _all: true },
      _max: { createdAt: true },
      where: createdAtRange(range.start, range.end),
    }),
    db.monthlyReport.findMany({ select: { id: true, title: true } }),
  ]);

  const perReportRaw = await db.$queryRaw<{ reportId: string; bucket: string; count: number }[]>`
    SELECT "reportId",
           to_char(("createdAt" AT TIME ZONE 'Africa/Lagos'), ${fmt}) AS bucket,
           count(*)::int AS count
    FROM "report_download_leads"
    WHERE "createdAt" >= ${new Date(range.start)}
      AND "createdAt" < ${new Date(range.end)}
    GROUP BY 1, 2`;

  const titleById = new Map(allReports.map((report) => [report.id, report.title]));
  const byReportMs = new Map<string, number[]>();
  for (const row of perReportRaw) {
    const reportId = row.reportId;
    const list = byReportMs.get(reportId) ?? [];
    list.push(bucketKeyToMs(row.bucket, range.granularity), row.count);
    byReportMs.set(reportId, list);
  }

  const performance = groups
    .map((group) => ({
      id: group.reportId,
      title: titleById.get(group.reportId) ?? "Unknown report",
      downloads: group._count._all,
      latestDownloadAt: group._max.createdAt ? group._max.createdAt.toISOString() : null,
    }))
    .sort((a, b) => b.downloads - a.downloads);

  const perReportTrend = [...byReportMs.entries()].map(([reportId, list]): { reportId: string; points: { bucket: string; value: number }[] } => {
    const rows: { bucketMs: number; count: number }[] = [];
    for (let i = 0; i < list.length; i += 2) rows.push({ bucketMs: list[i], count: list[i + 1] });
    return { reportId, points: zeroFillSeries(rows, range.start, range.bucketCount, range.granularity) };
  });

  return {
    downloads: total,
    uniqueEmails: uniqueEmails.length,
    latestDownloadAt: latest?.createdAt.toISOString() ?? null,
    trend,
    performance,
    perReportTrend,
  };
}

// ---- Enquiry intelligence ---------------------------------------------------

async function getEnquiryAnalytics(range: RangeDefinition): Promise<EnquiryIntelligence> {
  const [total, open, resolved, spam, trend, statusGroups, recent] = await Promise.all([
    db.enquiry.count({ where: createdAtRange(range.start, range.end) }),
    db.enquiry.count({ where: { status: { in: [...OPEN_ENQUIRY_STATUSES] } } }),
    db.enquiry.count({ where: { status: { in: ["RESPONDED", "CLOSED"] } } }),
    db.enquiry.count({ where: { status: "SPAM" } }),
    (async () => {
      const rows = await bucketedCountQuery({ table: "enquiries", column: "createdAt" })(
        bucketFormat(range.granularity),
        new Date(range.start),
        new Date(range.end),
      );
      const points = rows.map((row) => ({ bucketMs: bucketKeyToMs(row.bucket, range.granularity), count: row.count }));
      return zeroFillSeries(points, range.start, range.bucketCount, range.granularity);
    })(),
    db.enquiry.groupBy({ by: ["status"], _count: { _all: true } }),
    db.enquiry.findMany({
      orderBy: { createdAt: "desc" },
      take: 5,
      select: { id: true, subject: true, status: true, createdAt: true },
    }),
  ]);

  const statusDistribution = statusGroups
    .map((group) => ({ status: group.status, count: group._count._all }))
    .sort((a, b) => b.count - a.count);

  return {
    total,
    open,
    resolved,
    spam,
    trend,
    statusDistribution,
    recent: recent.map((item) => ({
      id: item.id,
      subject: item.subject ? (item.subject.length > 160 ? `${item.subject.slice(0, 160)}…` : item.subject) : null,
      status: item.status,
      createdAt: item.createdAt.toISOString(),
    })),
  };
}

// ---- Career intelligence ----------------------------------------------------

async function getCareerAnalytics(range: RangeDefinition): Promise<CareerIntelligence> {
  const [total, activeVacancies, trend, statusGroups, jobGroups, recent, jobs] = await Promise.all([
    db.jobApplication.count({ where: createdAtRange(range.start, range.end) }),
    db.job.count({ where: { status: "PUBLISHED" } }),
    (async () => {
      const rows = await bucketedCountQuery({ table: "job_applications", column: "createdAt" })(
        bucketFormat(range.granularity),
        new Date(range.start),
        new Date(range.end),
      );
      const points = rows.map((row) => ({ bucketMs: bucketKeyToMs(row.bucket, range.granularity), count: row.count }));
      return zeroFillSeries(points, range.start, range.bucketCount, range.granularity);
    })(),
    db.jobApplication.groupBy({ by: ["status"], _count: { _all: true } }),
    db.jobApplication.groupBy({ by: ["jobId"], _count: { _all: true }, where: createdAtRange(range.start, range.end) }),
    db.jobApplication.findMany({
      orderBy: { createdAt: "desc" },
      take: 5,
      select: { id: true, jobId: true, status: true, createdAt: true },
    }),
    db.job.findMany({ select: { id: true, title: true } }),
  ]);

  const titleByJob = new Map(jobs.map((job) => [job.id, job.title]));

  const byJob = jobGroups
    .map((group) => ({
      id: group.jobId,
      title: titleByJob.get(group.jobId) ?? "Unknown role",
      applications: group._count._all,
    }))
    .sort((a, b) => b.applications - a.applications);

  return {
    total,
    activeVacancies,
    trend,
    statusDistribution: statusGroups
      .map((group) => ({ status: group.status, count: group._count._all }))
      .sort((a, b) => b.count - a.count),
    byJob,
    recent: recent.map((item) => ({
      id: item.id,
      jobTitle: titleByJob.get(item.jobId) ?? "Unknown role",
      status: item.status,
      createdAt: item.createdAt.toISOString(),
    })),
  };
}

// ---- Newsletter intelligence ------------------------------------------------

async function getNewsletterAnalytics(range: RangeDefinition): Promise<NewsletterIntelligence> {
  const [total, newInRange, confirmed, pending, unsubscribed, trend, statusGroups] =
    await Promise.all([
      db.subscriber.count(),
      db.subscriber.count({ where: createdAtRange(range.start, range.end) }),
      db.subscriber.count({ where: { status: "SUBSCRIBED" } }),
      db.subscriber.count({ where: { status: "PENDING" } }),
      db.subscriber.count({ where: { status: "UNSUBSCRIBED" } }),
      (async () => {
        const rows = await bucketedCountQuery({ table: "subscribers", column: "createdAt" })(
          bucketFormat(range.granularity),
          new Date(range.start),
          new Date(range.end),
        );
        const points = rows.map((row) => ({ bucketMs: bucketKeyToMs(row.bucket, range.granularity), count: row.count }));
        return zeroFillSeries(points, range.start, range.bucketCount, range.granularity);
      })(),
      db.subscriber.groupBy({ by: ["status"], _count: { _all: true } }),
    ]);

  return {
    total,
    newInRange,
    confirmed,
    pending,
    unsubscribed,
    trend,
    statusDistribution: statusGroups
      .map((group) => ({ status: group.status, count: group._count._all }))
      .sort((a, b) => b.count - a.count),
  };
}

// ---- Content intelligence ---------------------------------------------------

async function getContentAnalytics(range: RangeDefinition): Promise<ContentIntelligence> {
  const [insightsPublished, reportsPublished, trend, categoryGroups, tagGroups, reportsOfInterest] = await Promise.all([
    db.article.count({ where: { status: "PUBLISHED", ...publishedAtRange(range.start, range.end) } }),
    db.monthlyReport.count({ where: { status: "PUBLISHED", ...publishedAtRange(range.start, range.end) } }),
    contentPublicationSeries(range).then((rows) => zeroFillSeries(rows, range.start, range.bucketCount, range.granularity)),
    db.article.groupBy({
      by: ["categoryId"],
      _count: { _all: true },
      where: { status: "PUBLISHED", ...publishedAtRange(range.start, range.end) },
    }),
    db.article.groupBy({
      by: ["id"],
      _count: { _all: true },
      where: { status: "PUBLISHED", ...publishedAtRange(range.start, range.end) },
    }),
    db.monthlyReport.findMany({
      where: { status: "PUBLISHED", ...publishedAtRange(range.start, range.end) },
      orderBy: { publishedAt: "desc" },
      select: { id: true, title: true, issueLabel: true, publishedAt: true },
    }),
  ]);

  const [categories, taggedArticles] = await Promise.all([
    db.category.findMany({
      where: { id: { in: categoryGroups.map((group) => group.categoryId) } },
      select: { id: true, name: true },
    }),
    db.article.findMany({
      where: { id: { in: tagGroups.map((group) => group.id) } },
      select: { id: true, tags: { select: { id: true, name: true } } },
    }),
  ]);

  const categoryNames = new Map(categories.map((category) => [category.id, category.name]));
  const allTags = new Map<string, number>();
  for (const article of taggedArticles) {
    for (const tag of article.tags) allTags.set(tag.id, (allTags.get(tag.id) ?? 0) + 1);
  }
  const tagNames = new Map<string, string>();
  for (const article of taggedArticles) for (const tag of article.tags) tagNames.set(tag.id, tag.name);

  return {
    insightsPublished,
    reportsPublished,
    totalPublished: insightsPublished + reportsPublished,
    trend,
    byCategory: categoryGroups
      .map((group) => ({ id: group.categoryId, name: categoryNames.get(group.categoryId) ?? "Uncategorised", published: group._count._all }))
      .sort((a, b) => b.published - a.published),
    byTag: [...allTags.entries()]
      .map(([id, published]) => ({ id, name: tagNames.get(id) ?? "—", published }))
      .sort((a, b) => b.published - a.published)
      .slice(0, 10),
    reports: reportsOfInterest.map((report) => ({
      id: report.id,
      title: report.title,
      issueLabel: report.issueLabel,
      publishedAt: report.publishedAt!.toISOString(),
    })),
  };
}

// ---- Live activity ----------------------------------------------------------

/**
 * One authoritative administrative activity source: the append-only AuditLog.
 * Non-audit public pipeline rows (downloads, enquiries, applications) are
 * surfaced by the KPI sections; the feed below focuses exclusively on the
 * admin-activity history that already drives the Audit Log page — and is
 * gated behind `AUDIT_VIEW`; the dedicated `/activity` endpoint enforces its
 * own permission check.
 */
async function getRecentActivity(visibility: AnalyticsVisibility): Promise<ActivityFeedItem[]> {
  if (!visibility.audit) return [];
  const { items } = await listActivityFeed({}, { limit: 12 });
  return items;
}

// ---- Legal operations intelligence ----------------------------------------

function activityTrend(
  dates: Date[],
  range: RangeDefinition,
): { bucket: string; value: number }[] {
  const counts = new Map<number, number>();
  for (const date of dates) {
    const localDate = new Date(date.getTime() + LAGOS_OFFSET_MS);
    const bucketMs =
      lagosDayStartUtcMs(date.getTime()) +
      (range.granularity === "hour" ? localDate.getUTCHours() * 3_600_000 : 0);
    counts.set(bucketMs, (counts.get(bucketMs) ?? 0) + 1);
  }
  return zeroFillSeries(
    [...counts].map(([bucketMs, count]) => ({ bucketMs, count })),
    range.start,
    range.bucketCount,
    range.granularity,
  );
}

async function getLegalOperationsAnalytics(
  range: RangeDefinition,
  current: LegalAccessContext,
): Promise<LegalOperationsIntelligence> {
  const canMatters = current.permissions.includes("MATTER_VIEW");
  const canTasks = current.permissions.includes("TASK_VIEW");
  const canDiary = current.permissions.includes("DIARY_VIEW");
  const start = new Date(range.start);
  const end = new Date(range.end);

  const [activeMatters, matterGroups, matterRows, completedTasks, diaryLogs] = await Promise.all([
    canMatters
      ? db.matter.count({
          where: {
            AND: [matterScopeWhere(current), { status: { in: ["OPEN", "ACTIVE"] } }],
          },
        })
      : Promise.resolve(null),
    canMatters
      ? db.matter.groupBy({
          by: ["status"],
          _count: { _all: true },
          where: matterScopeWhere(current),
        })
      : Promise.resolve([]),
    canMatters
      ? db.matter.findMany({
          where: {
            AND: [
              matterScopeWhere(current),
              { OR: [{ createdAt: { gte: start, lt: end } }, { closedAt: { gte: start, lt: end } }] },
            ],
          },
          select: { createdAt: true, closedAt: true, status: true },
        })
      : Promise.resolve([]),
    canTasks
      ? db.activities.findMany({
          where: {
            AND: [
              taskScopeWhere(current),
              {
                kind: "TASK",
                status: "COMPLETED",
                completedAt: { gte: start, lt: end },
              },
            ],
          },
          select: { completedAt: true },
        })
      : Promise.resolve([]),
    canDiary
      ? db.auditLog.findMany({
          where: {
            action: "DIARY_EVENT_COMPLETED",
            entityType: "CalendarEvent",
            entityId: { not: null },
            createdAt: { gte: start, lt: end },
          },
          select: { entityId: true, createdAt: true },
        })
      : Promise.resolve([]),
  ]);

  const diaryEventIds = [...new Set(diaryLogs.map((entry) => entry.entityId).filter((id): id is string => id !== null))];
  const visibleDiaryEventIds = canDiary && diaryEventIds.length > 0
    ? new Set((await db.calendar_events.findMany({
        where: {
          AND: [
            diaryScopeWhere(current),
            { id: { in: diaryEventIds }, status: "COMPLETED" },
          ],
        },
        select: { id: true },
      })).map((event) => event.id))
    : new Set<string>();

  const mattersOpenedAt = matterRows.map((matter) => matter.createdAt).filter((date) => date >= start && date < end);
  const mattersClosedAt = matterRows
    .filter((matter) => matter.status === "CLOSED" && matter.closedAt !== null && matter.closedAt >= start && matter.closedAt < end)
    .map((matter) => matter.closedAt!);
  const tasksPerformedAt = completedTasks.flatMap((task) => (task.completedAt ? [task.completedAt] : []));
  const diaryPerformedAt = diaryLogs
    .filter((entry) => entry.entityId !== null && visibleDiaryEventIds.has(entry.entityId))
    .map((entry) => entry.createdAt);

  const matterTrend = activityTrend(mattersOpenedAt, range);
  const taskTrend = activityTrend(tasksPerformedAt, range);
  const diaryTrend = activityTrend(diaryPerformedAt, range);

  return {
    activeMatters,
    mattersOpened: canMatters ? mattersOpenedAt.length : null,
    mattersClosed: canMatters ? mattersClosedAt.length : null,
    tasksPerformed: canTasks ? tasksPerformedAt.length : null,
    diaryEventsPerformed: canDiary ? diaryPerformedAt.length : null,
    matterStatusDistribution: matterGroups
      .map((group) => ({ status: group.status, count: group._count._all }))
      .sort((a, b) => b.count - a.count),
    granularity: range.granularity,
    trend: matterTrend.map((point, index) => ({
      bucket: point.bucket,
      mattersOpened: canMatters ? point.value : 0,
      tasksPerformed: canTasks ? taskTrend[index]?.value ?? 0 : 0,
      diaryEventsPerformed: canDiary ? diaryTrend[index]?.value ?? 0 : 0,
    })),
  };
}

// ---- Visibility -------------------------------------------------------------

export function analyticsVisibilityFor(role: AdminRole, legalOperations = false): AnalyticsVisibility {
  return {
    reports: hasPermission(role, "REPORT_VIEW"),
    enquiries: hasPermission(role, "ENQUIRY_VIEW"),
    careers: hasPermission(role, "CAREER_VIEW"),
    newsletter: hasPermission(role, "NEWSLETTER_VIEW"),
    content: hasPermission(role, "INSIGHT_VIEW") || hasPermission(role, "REPORT_VIEW"),
    audit: hasPermission(role, "AUDIT_VIEW"),
    legalOperations,
  };
}

// ---- Dashboard assembly -----------------------------------------------------

export async function getAnalyticsDashboard(
  range: AnalyticsRangeKey,
  visibility: AnalyticsVisibility,
  nowMs: number = Date.now(),
  legalContext?: LegalAccessContext | null,
): Promise<AnalyticsDashboard> {
  const def = getRangeDefinition(range, nowMs);

  const [kpis, activity, reports, enquiries, careers, newsletter, content, legalOperations, recentActivity] = await Promise.all([
    buildKpis(def, visibility),
    getActivityTrend(def, visibility),
    visibility.reports ? getReportAnalytics(def) : Promise.resolve(null),
    visibility.enquiries ? getEnquiryAnalytics(def) : Promise.resolve(null),
    visibility.careers ? getCareerAnalytics(def) : Promise.resolve(null),
    visibility.newsletter ? getNewsletterAnalytics(def) : Promise.resolve(null),
    visibility.content ? getContentAnalytics(def) : Promise.resolve(null),
    visibility.legalOperations && legalContext
      ? getLegalOperationsAnalytics(def, legalContext)
      : Promise.resolve(null),
    getRecentActivity(visibility),
  ]);

  return {
    range,
    generatedAt: toIsoInstant(nowMs),
    kpis,
    activity,
    reports,
    enquiries,
    careers,
    newsletter,
    content,
    legalOperations,
    recentActivity,
    visibility,
  };
}