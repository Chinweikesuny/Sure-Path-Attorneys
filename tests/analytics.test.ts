import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import {
  AdminRole,
  AdminStatus,
  ClientType,
  DiaryEventStatus,
  EnquiryStatus,
  JobStatus,
  MatterStatus,
  PublishStatus,
  SubscriberStatus,
  TaskStatus,
} from "@prisma/client";
import { db } from "@/lib/db";
import { analyticsVisibilityFor, getAnalyticsDashboard } from "@/lib/analytics/service";
import type { ActivitySeriesKey, AnalyticsVisibility } from "@/lib/analytics";
import type { LegalAccessContext } from "@/lib/auth/legal-access";

/**
 * Phase 24 — the visual intelligence dashboard end-to-end.
 *
 * Assembles realistic fixtures across every lead pipeline and pins the
 * dashboard DTO produced by `getAnalyticsDashboard`, including the report-lead
 * flow, visibility gating and the honest zero path.
 *
 * House discipline: unique ids/suffix, exclusive fixture ownership, and
 * cleanup that removes ONLY what this suite created.
 */

const SUFFIX = Date.now().toString(36);
const unique = (word: string) => `${word}-${SUFFIX}`;

const userId: string | null = null;
let adminId = "";
let teamId = "";
let categoryId = "";
let articleId = "";
let reportId = "";
let leadId = "";
let jobId = "";
let applicationId = "";
let subscriberId = "";
let enquiryId = "";
let auditPublishedId = "";
let auditDownloadId = "";
let clientId = "";
let matterId = "";
let taskId = "";
let diaryEventId = "";
let diaryCompletionAuditId = "";

const ALL_VISIBLE: AnalyticsVisibility = {
  reports: true,
  enquiries: true,
  careers: true,
  newsletter: true,
  content: true,
  audit: false,
  legalOperations: false,
};

const AUDIT_VISIBLE: AnalyticsVisibility = { ...ALL_VISIBLE, audit: true };

before(async () => {
  const admin = await db.adminUser.create({
    data: {
      email: unique("analytics@example.com"),
      name: unique("Analytics Tester"),
      role: AdminRole.SUPER_ADMIN,
      status: AdminStatus.ACTIVE,
      userId: null,
    },
    select: { id: true },
  });
  adminId = admin.id;

  const client = await db.client.create({
    data: { name: unique("Legal analytics client"), type: ClientType.INDIVIDUAL, createdById: adminId },
    select: { id: true },
  });
  clientId = client.id;

  const matter = await db.matter.create({
    data: {
      number: unique("ANALYTICS-MATTER"),
      title: unique("Legal analytics fixture"),
      clientId,
      leadAdminId: adminId,
      status: MatterStatus.ACTIVE,
    },
    select: { id: true },
  });
  matterId = matter.id;

  const task = await db.activities.create({
    data: {
      matterId,
      kind: "TASK",
      title: unique("Completed analytics task"),
      status: TaskStatus.COMPLETED,
      completedAt: new Date(),
      createdById: adminId,
    },
    select: { id: true },
  });
  taskId = task.id;

  const diaryEvent = await db.calendar_events.create({
    data: {
      matterId,
      adminUserId: adminId,
      title: unique("Performed analytics diary event"),
      startAt: new Date(),
      status: DiaryEventStatus.COMPLETED,
    },
    select: { id: true },
  });
  diaryEventId = diaryEvent.id;

  const diaryCompletionAudit = await db.auditLog.create({
    data: {
      actorId: adminId,
      action: "DIARY_EVENT_COMPLETED",
      entityType: "CalendarEvent",
      entityId: diaryEventId,
      matterId,
    },
    select: { id: true },
  });
  diaryCompletionAuditId = diaryCompletionAudit.id;

  const team = await db.teamMember.create({
    data: {
      slug: unique("analytics-author"),
      name: unique("Fixtures Author"),
      title: "Associate",
      position: "0",
      shortBio: "b",
      bio: "b",
      education: [],
      qualifications: [],
      memberships: [],
      publications: [],
      barAdmissions: [],
      languages: [],
      status: PublishStatus.PUBLISHED,
    },
    select: { id: true },
  });
  teamId = team.id;

  const category = await db.category.create({
    data: { slug: unique("cat"), name: unique("Analytics Category") },
    select: { id: true },
  });
  categoryId = category.id;

  const article = await db.article.create({
    data: {
      slug: unique("insight"),
      title: unique("Analytics fixture insight"),
      excerpt: "e",
      body: "b",
      authorId: teamId,
      categoryId,
      publishedAt: new Date(),
      status: PublishStatus.PUBLISHED,
    },
    select: { id: true },
  });
  articleId = article.id;

  const report = await db.monthlyReport.create({
    data: {
      slug: unique("report"),
      title: unique("Analytics fixture report"),
      issueLabel: unique("Sept 2026"),
      summary: "s",
      body: "b",
      authorId: teamId,
      publishedAt: new Date(),
      status: PublishStatus.PUBLISHED,
    },
    select: { id: true },
  });
  reportId = report.id;

  const lead = await db.reportDownloadLead.create({
    data: {
      reportId,
      name: unique("Downloader"),
      email: unique("downloader@example.com"),
      organisation: unique("Org"),
    },
    select: { id: true },
  });
  leadId = lead.id;

  const job = await db.job.create({
    data: {
      slug: unique("role"),
      title: unique("Legal Analyst"),
      type: "FULL_TIME",
      summary: "s",
      description: "d",
      requirements: [],
      status: JobStatus.PUBLISHED,
      publishedAt: new Date(),
    },
    select: { id: true },
  });
  jobId = job.id;

  const application = await db.jobApplication.create({
    data: { jobId, fullName: unique("Applicant"), email: unique("applicant@example.com") },
    select: { id: true },
  });
  applicationId = application.id;

  const subscriber = await db.subscriber.create({
    data: { email: unique("subscriber@example.com"), status: SubscriberStatus.SUBSCRIBED, source: "footer", consentAt: new Date() },
    select: { id: true },
  });
  subscriberId = subscriber.id;

  const enquiry = await db.enquiry.create({
    data: {
      name: unique("Enquirer"),
      email: unique("enquirer@example.com"),
      subject: unique("Fixtures subject"),
      message: "m",
      status: EnquiryStatus.NEW,
      source: "website",
    },
    select: { id: true },
  });
  enquiryId = enquiry.id;

  const reportRow = await db.monthlyReport.findUnique({ where: { id: reportId }, select: { title: true, slug: true } });
  const published = await db.auditLog.create({
    data: {
      actorId: adminId,
      action: "REPORT_PUBLISHED",
      entityType: "MonthlyReport",
      entityId: reportId,
      metadata: { title: reportRow!.title, slug: reportRow!.slug },
    },
    select: { id: true },
  });
  auditPublishedId = published.id;

  const downloaded = await db.auditLog.create({
    data: {
      actorId: null,
      action: "REPORT_PDF_DOWNLOADED",
      entityType: "MonthlyReport",
      entityId: reportId,
      metadata: { title: reportRow!.title, slug: reportRow!.slug },
    },
    select: { id: true },
  });
  auditDownloadId = downloaded.id;
});

after(async () => {
  const ids = {
    leads: [leadId],
    enquiries: [enquiryId],
    applications: [applicationId],
    subscribers: [subscriberId],
    audit: [auditPublishedId, auditDownloadId],
  };
  await db.auditLog.deleteMany({ where: { id: { in: [...ids.audit, diaryCompletionAuditId] } } });
  await db.calendar_events.deleteMany({ where: { id: diaryEventId } });
  await db.activities.deleteMany({ where: { id: taskId } });
  await db.matter.deleteMany({ where: { id: matterId } });
  await db.client.deleteMany({ where: { id: clientId } });
  await db.reportDownloadLead.deleteMany({ where: { id: { in: ids.leads } } });
  await db.enquiry.deleteMany({ where: { id: { in: ids.enquiries } } });
  await db.jobApplication.deleteMany({ where: { id: { in: ids.applications } } });
  await db.subscriber.deleteMany({ where: { id: { in: ids.subscribers } } });
  await db.article.deleteMany({ where: { id: articleId } });
  await db.monthlyReport.deleteMany({ where: { id: reportId } });
  await db.job.deleteMany({ where: { id: jobId } });
  await db.category.deleteMany({ where: { id: categoryId } });
  await db.teamMember.deleteMany({ where: { id: teamId } });
  if (userId) await db.user.deleteMany({ where: { id: userId } });
  await db.adminUser.deleteMany({ where: { id: adminId } });
});

test("dashboard KPIs surface every pipeline the role can see", async () => {
  const dashboard = await getAnalyticsDashboard("30d", ALL_VISIBLE);

  assert.equal(dashboard.range, "30d");
  assert.match(dashboard.generatedAt, /T/);

  const byKey = new Map(dashboard.kpis.map((kpi) => [kpi.key, kpi]));
  assert.ok(byKey.get("report-downloads"), "report-downloads KPI present");
  assert.ok((byKey.get("report-downloads")!.value) >= 1, "leads counted");
  assert.ok((byKey.get("enquiries")!.value) >= 1, "enquiries counted");
  assert.ok((byKey.get("applications")!.value) >= 1, "applications counted");
  assert.ok((byKey.get("subscribers")!.value) >= 1, "new subscribers counted");
  assert.ok((byKey.get("content-published")!.value) >= 1, "publications counted");
});

test("legal analytics includes scoped matters and work marked performed", async () => {
  const admin = await db.adminUser.findUnique({ where: { id: adminId } });
  assert.ok(admin);
  const legalContext: LegalAccessContext = {
    user: { id: "analytics-fixture", name: admin.name, email: admin.email, image: null },
    admin,
    legalStaff: null,
    legalRole: "SUPER_ADMIN",
    permissions: ["MATTER_VIEW", "TASK_VIEW", "DIARY_VIEW"],
  };
  const visibility = { ...ALL_VISIBLE, legalOperations: true };
  const dashboard = await getAnalyticsDashboard("today", visibility, Date.now(), legalContext);

  assert.ok(dashboard.legalOperations);
  assert.ok(dashboard.legalOperations.activeMatters! >= 1);
  assert.ok(dashboard.legalOperations.mattersOpened! >= 1);
  assert.ok(dashboard.legalOperations.tasksPerformed! >= 1);
  assert.ok(dashboard.legalOperations.diaryEventsPerformed! >= 1);
  assert.ok(dashboard.legalOperations.matterStatusDistribution.some((point) => point.status === "ACTIVE" && point.count >= 1));
  assert.ok(dashboard.legalOperations.trend.some((point) =>
    point.mattersOpened > 0 && point.tasksPerformed > 0 && point.diaryEventsPerformed > 0,
  ));
});

test("activity timeline aligns all visible series on the window", async () => {
  const dashboard = await getAnalyticsDashboard("30d", ALL_VISIBLE);

  assert.equal(dashboard.activity.granularity, "day");
  assert.ok(dashboard.activity.points.length >= 30, "honest zero-filled daily series");
  const seriesKeySet = new Set(dashboard.activity.series.map((s) => s.key));
  const expectedKeys: ActivitySeriesKey[] = ["reportDownloads", "enquiries", "applications", "subscribers", "contentPublished"];
  for (const key of expectedKeys) {
    assert.ok(seriesKeySet.has(key), `${key} series present`);
  }

  const daily = Object.fromEntries(
    dashboard.activity.points.map((point) => [
      point.bucket,
      { reportDownloads: point.reportDownloads, contentPublished: point.contentPublished },
    ]),
  );
  const firstBucket = dashboard.activity.points[0].bucket;
  assert.ok((daily[firstBucket]?.reportDownloads ?? 0) >= 0);

  const sumDownloads = dashboard.activity.points.reduce((sum, point) => sum + point.reportDownloads, 0);
  const sumPublished = dashboard.activity.points.reduce((sum, point) => sum + point.contentPublished, 0);
  assert.ok(sumDownloads >= 1, "fixture lead is in the series");
  assert.ok(sumPublished >= 1, "fixture publication is in the series");
});

test("report intelligence flows through ranking, trend and per-report drill-down", async () => {
  const dashboard = await getAnalyticsDashboard("30d", ALL_VISIBLE);
  assert.ok(dashboard.reports, "reports block present");

  assert.ok(dashboard.reports.downloads >= 1);
  assert.ok(dashboard.reports.uniqueEmails >= 1);
  assert.ok(dashboard.reports.latestDownloadAt, "latest download recorded");

  const performance = dashboard.reports.performance.find((item) => item.id === reportId);
  assert.ok(performance, "fixture report ranked");
  assert.equal(performance.title, await db.monthlyReport.findUnique({ where: { id: reportId }, select: { title: true } }).then((row) => row!.title));
  assert.ok(performance.downloads >= 1);

  const totalTrendValue = dashboard.reports.trend.reduce((sum, point) => sum + point.value, 0);
  assert.ok(totalTrendValue >= 1, "report download trend includes the fixture");

  const perReport = dashboard.reports.perReportTrend.find((trend) => trend.reportId === reportId);
  assert.ok(perReport, "per-report drill-down present");
  assert.ok(perReport.points.reduce((sum, point) => sum + point.value, 0) >= 1);
});

test("enquiry, careers and newsletter intelligence are aggregated", async () => {
  const dashboard = await getAnalyticsDashboard("30d", ALL_VISIBLE);

  assert.ok(dashboard.enquiries, "enquiries block present");
  assert.ok(dashboard.enquiries.total >= 1);
  assert.ok(dashboard.enquiries.statusDistribution.some((point) => point.status === EnquiryStatus.NEW));

  assert.ok(dashboard.careers, "careers block present");
  assert.ok(dashboard.careers.total >= 1);
  assert.ok(dashboard.careers.activeVacancies >= 1);
  assert.ok(dashboard.careers.byJob.some((job) => job.id === jobId && job.applications >= 1));

  assert.ok(dashboard.newsletter, "newsletter block present");
  assert.ok(dashboard.newsletter.total >= 1);
  assert.ok(dashboard.newsletter.newInRange >= 1);
  assert.ok(dashboard.newsletter.confirmed >= 1);
  assert.ok(dashboard.newsletter.statusDistribution.some((point) => point.status === SubscriberStatus.SUBSCRIBED));
});

test("content intelligence includes published insights and reports", async () => {
  const dashboard = await getAnalyticsDashboard("30d", ALL_VISIBLE);
  assert.ok(dashboard.content, "content block present");

  assert.ok(dashboard.content.totalPublished >= 2, "fixture article + report counted");
  assert.ok(dashboard.content.byCategory.some((item) => item.id === categoryId && item.published >= 1));
  assert.ok(dashboard.content.reports.some((report) => report.id === reportId));
});

test("live activity feed is the audit-backed administrative history", async () => {
  const dashboard = await getAnalyticsDashboard("30d", AUDIT_VISIBLE);
  assert.ok(dashboard.recentActivity.length >= 1, "audit-backed feed populated");

  const published = dashboard.recentActivity.find((event) => event.id === auditPublishedId);
  assert.ok(published, "publish event present");
  assert.equal(published.action, "REPORT_PUBLISHED");
  assert.equal(published.source, "reports");
  assert.equal(published.actor?.name, unique("Analytics Tester"));
  assert.match(published.resource?.name ?? "", /Analytics fixture report/);

  const downloaded = dashboard.recentActivity.find((event) => event.id === auditDownloadId);
  assert.ok(downloaded, "public download event present");
  assert.equal(downloaded.source, "reports");
  assert.equal(downloaded.actor, null, "public action is never attributed to an admin");
  assert.match(downloaded.resource?.name ?? "", /Analytics fixture report/);
});

test("roles without AUDIT_VIEW get an empty activity feed", async () => {
  const dashboard = await getAnalyticsDashboard("30d", ALL_VISIBLE);
  assert.deepEqual(dashboard.recentActivity, []);
});

test("visibility gating follows the requesting role", () => {
  assert.deepEqual(analyticsVisibilityFor(AdminRole.SUPER_ADMIN), {
    reports: true,
    enquiries: true,
    careers: true,
    newsletter: true,
    content: true,
    audit: true,
    legalOperations: false,
  });
  assert.deepEqual(analyticsVisibilityFor(AdminRole.EDITOR), {
    reports: true,
    enquiries: true,
    careers: true,
    newsletter: false,
    content: true,
    audit: false,
    legalOperations: false,
  });
});

test("an empty window renders honest zeros, never fabricated aggregates", async () => {
  const nowMs = Date.now() + 100 * 86_400_000;
  const dashboard = await getAnalyticsDashboard("30d", ALL_VISIBLE, nowMs);

  assert.equal(dashboard.reports!.downloads, 0);
  assert.equal(dashboard.enquiries!.total, 0);
  assert.equal(dashboard.careers!.total, 0);
  assert.equal(dashboard.newsletter!.newInRange, 0);
  assert.equal(dashboard.reports!.trend.reduce((sum, point) => sum + point.value, 0), 0);
  assert.equal(dashboard.activity.points.length, 30);
  assert.ok(dashboard.activity.points.every((point) => point.reportDownloads === 0));
});

test("a role with no visible domain gets empty sections and an empty feed", async () => {
  const none: AnalyticsVisibility = {
    reports: false,
    enquiries: false,
    careers: false,
    newsletter: false,
    content: false,
    audit: false,
    legalOperations: false,
  };
  const dashboard = await getAnalyticsDashboard("30d", none);

  assert.deepEqual(dashboard.kpis, []);
  assert.equal(dashboard.reports, null);
  assert.equal(dashboard.enquiries, null);
  assert.equal(dashboard.careers, null);
  assert.equal(dashboard.newsletter, null);
  assert.equal(dashboard.content, null);
  assert.equal(dashboard.activity.series.length, 0);
  assert.deepEqual(dashboard.recentActivity, []);
});