import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { AdminRole, AdminStatus, ApplicationStatus, EnquiryStatus, JobStatus, JobType, SubscriberStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { getAdminAnalytics, getApplicationAnalytics, getEnquiryAnalytics, getReportLeadAnalytics, getSubscriberAnalytics } from "@/lib/admin/analytics";
import { monthKey } from "@/lib/admin/analytics-helpers";

/**
 * Phase 20 — DB-backed analytics. Uses real rows exactly like
 * notifications.test.ts: unique ids, a dedicated administrator, and cleanup
 * that deletes ONLY what this suite created. Counts are asserted as DELTAS
 * against a pre-fixture snapshot so the tests stay deterministic no matter what
 * production data already exists.
 */

const SUFFIX = Date.now().toString(36);
const unique = (word: string) => `${word}-${SUFFIX}`;

let adminId: string;
let jobId: string;
let reportAId: string;
let reportBId: string;

const created = {
  admins: [] as string[],
  jobs: [] as string[],
  reports: [] as string[],
  enquiries: [] as string[],
  applications: [] as string[],
  leads: [] as string[],
  subscribers: [] as string[],
};

const NOW = new Date();
const TWO_MONTHS_AGO = new Date(Date.now() - 62 * 86_400_000);
const YESTERDAY = new Date(Date.now() - 86_400_000);

function statusCounts(distribution: { status: string; count: number }[]): Map<string, number> {
  return new Map(distribution.map((point) => [point.status, point.count]));
}

function delta(previous: number | undefined, next: number | undefined): number {
  return (next ?? 0) - (previous ?? 0);
}

before(async () => {
  const admin = await db.adminUser.create({
    data: { email: unique("phase20@example.com"), name: unique("Phase 20 Tester"), role: AdminRole.SUPER_ADMIN, status: AdminStatus.ACTIVE },
    select: { id: true },
  });
  adminId = admin.id;
  created.admins.push(adminId);

  const job = await db.job.create({
    data: {
      slug: unique("phase20-paralegal"),
      title: unique("Phase 20 Paralegal"),
      type: JobType.FULL_TIME,
      summary: unique("summary"),
      description: unique("description"),
      requirements: ["one"],
      status: JobStatus.PUBLISHED,
    },
    select: { id: true },
  });
  jobId = job.id;
  created.jobs.push(jobId);

  const reportA = await db.monthlyReport.create({
    data: { slug: unique("phase20-rpt-a"), title: unique("Phase 20 Report A"), issueLabel: unique("issue"), summary: "s", body: "b" },
    select: { id: true },
  });
  reportAId = reportA.id;
  created.reports.push(reportAId);

  const reportB = await db.monthlyReport.create({
    data: { slug: unique("phase20-rpt-b"), title: unique("Phase 20 Report B"), issueLabel: unique("issue"), summary: "s", body: "b" },
    select: { id: true },
  });
  reportBId = reportB.id;
  created.reports.push(reportBId);
});

after(async () => {
  await db.reportDownloadLead.deleteMany({ where: { id: { in: created.leads } } });
  await db.enquiryNote.deleteMany({ where: { enquiryId: { in: created.enquiries } } });
  await db.enquiry.deleteMany({ where: { id: { in: created.enquiries } } });
  await db.jobApplication.deleteMany({ where: { id: { in: created.applications } } });
  await db.subscriber.deleteMany({ where: { id: { in: created.subscribers } } });
  for (const reportId of created.reports) {
    await db.monthlyReport.delete({ where: { id: reportId } });
  }
  for (const jobId of created.jobs) {
    await db.job.delete({ where: { id: jobId } });
  }
  await db.adminUser.deleteMany({ where: { id: { in: created.admins } } });
});

test("getAdminAnalytics honours permission-derived visibility (all off -> all null)", async () => {
  const analytics = await getAdminAnalytics({
    enquiries: false,
    applications: false,
    reports: false,
    newsletter: false,
  });
  assert.deepEqual(analytics, { enquiries: null, applications: null, reports: null, newsletter: null });
});

test("enquiry analytics reflect the created fixture exactly (delta assertions)", async () => {
  const before = await getEnquiryAnalytics();

  const e1 = await db.enquiry.create({ data: { name: unique("e1"), email: unique("a@example.com"), message: "m", status: EnquiryStatus.NEW, assignedToId: adminId }, select: { id: true } });
  const e2 = await db.enquiry.create({ data: { name: unique("e2"), email: unique("b@example.com"), message: "m", status: EnquiryStatus.NEW }, select: { id: true } });
  const e3 = await db.enquiry.create({ data: { name: unique("e3"), email: unique("c@example.com"), message: "m", status: EnquiryStatus.IN_REVIEW, followUpAt: YESTERDAY }, select: { id: true } });
  const e4 = await db.enquiry.create({ data: { name: unique("e4"), email: unique("d@example.com"), message: "m", status: EnquiryStatus.RESPONDED, respondedAt: NOW, createdAt: TWO_MONTHS_AGO }, select: { id: true } });
  const e5 = await db.enquiry.create({ data: { name: unique("e5"), email: unique("e@example.com"), message: "m", status: EnquiryStatus.CLOSED, closedAt: NOW }, select: { id: true } });
  const e6 = await db.enquiry.create({ data: { name: unique("e6"), email: unique("f@example.com"), message: "m", status: EnquiryStatus.SPAM }, select: { id: true } });
  created.enquiries.push(e1.id, e2.id, e3.id, e4.id, e5.id, e6.id);

  const after = await getEnquiryAnalytics();

  assert.equal(delta(before.total, after.total), 6);
  assert.equal(delta(before.open, after.open), 3, "NEW + IN_REVIEW only");
  assert.equal(delta(before.unassigned, after.unassigned), 2, "open rows with no assignee");

  const statusBefore = statusCounts(before.statusDistribution);
  const statusAfter = statusCounts(after.statusDistribution);
  assert.equal(delta(statusBefore.get(EnquiryStatus.NEW), statusAfter.get(EnquiryStatus.NEW)), 2);
  assert.equal(delta(statusBefore.get(EnquiryStatus.IN_REVIEW), statusAfter.get(EnquiryStatus.IN_REVIEW)), 1);
  assert.equal(delta(statusBefore.get(EnquiryStatus.RESPONDED), statusAfter.get(EnquiryStatus.RESPONDED)), 1);
  assert.equal(delta(statusBefore.get(EnquiryStatus.CLOSED), statusAfter.get(EnquiryStatus.CLOSED)), 1);
  assert.equal(delta(statusBefore.get(EnquiryStatus.SPAM), statusAfter.get(EnquiryStatus.SPAM)), 1);

  const currentBucket = monthKey(NOW);
  const pastBucket = monthKey(TWO_MONTHS_AGO);
  const byBucket = new Map(after.monthlySubmissions.map((p) => [p.bucket, p.count]));
  const beforeBucket = new Map(before.monthlySubmissions.map((p) => [p.bucket, p.count]));
  assert.equal(delta(beforeBucket.get(currentBucket), byBucket.get(currentBucket)), 5, "five enquiries created this month");
  assert.equal(delta(beforeBucket.get(pastBucket), byBucket.get(pastBucket)), 1, "one enquiry created two months ago");

  const workload = after.assigneeWorkload.find((point) => point.adminId === adminId);
  const priorWorkload = before.assigneeWorkload.find((point) => point.adminId === adminId);
  assert.equal((workload?.count ?? 0) - (priorWorkload?.count ?? 0), 1, "fixture admin carries one more open enquiry");
  assert.equal(workload?.adminName, unique("Phase 20 Tester"));
});

test("application analytics reflect the created fixture exactly (delta assertions)", async () => {
  const before = await getApplicationAnalytics();

  const a1 = await db.jobApplication.create({ data: { jobId, fullName: unique("Ayo"), email: unique("ayo@example.com"), status: ApplicationStatus.SUBMITTED }, select: { id: true } });
  const a2 = await db.jobApplication.create({ data: { jobId, fullName: unique("Bola"), email: unique("bola@example.com"), status: ApplicationStatus.REJECTED }, select: { id: true } });
  created.applications.push(a1.id, a2.id);

  const after = await getApplicationAnalytics();

  assert.equal(delta(before.total, after.total), 2);
  assert.equal(delta(before.pending, after.pending), 1, "SUBMITTED only");

  const statusBefore = statusCounts(before.statusDistribution);
  const statusAfter = statusCounts(after.statusDistribution);
  assert.equal(delta(statusBefore.get(ApplicationStatus.SUBMITTED), statusAfter.get(ApplicationStatus.SUBMITTED)), 1);
  assert.equal(delta(statusBefore.get(ApplicationStatus.REJECTED), statusAfter.get(ApplicationStatus.REJECTED)), 1);

  const jobPoint = after.perJob.find((point) => point.jobId === jobId);
  const jobBefore = before.perJob.find((point) => point.jobId === jobId);
  assert.equal((jobPoint?.count ?? 0) - (jobBefore?.count ?? 0), 2);
  assert.equal(jobPoint?.jobTitle, unique("Phase 20 Paralegal"));

  const currentBucket = monthKey(NOW);
  const byBucket = new Map(after.monthlySubmissions.map((p) => [p.bucket, p.count]));
  const beforeBucket = new Map(before.monthlySubmissions.map((p) => [p.bucket, p.count]));
  assert.equal(delta(beforeBucket.get(currentBucket), byBucket.get(currentBucket)), 2);
});

test("report-lead analytics dedup distinct emails (delta assertions)", async () => {
  const before = await getReportLeadAnalytics();

  const l1 = await db.reportDownloadLead.create({ data: { reportId: reportAId, name: "Ada", email: "ada@example.com" }, select: { id: true } });
  const l2 = await db.reportDownloadLead.create({ data: { reportId: reportAId, name: "Ada Smith", email: "ada@example.com" }, select: { id: true } });
  const l3 = await db.reportDownloadLead.create({ data: { reportId: reportBId, name: "Bola", email: "bola@example.com" }, select: { id: true } });
  created.leads.push(l1.id, l2.id, l3.id);

  const after = await getReportLeadAnalytics();

  assert.equal(delta(before.total, after.total), 3, "three download records");
  assert.equal(delta(before.uniqueEmails, after.uniqueEmails), 2, "only two DISTINCT emails");

  const reportA = after.reportDistribution.find((point) => point.reportId === reportAId);
  const reportB = after.reportDistribution.find((point) => point.reportId === reportBId);
  const reportABefore = before.reportDistribution.find((point) => point.reportId === reportAId);
  const reportBBefore = before.reportDistribution.find((point) => point.reportId === reportBId);
  assert.equal((reportA?.count ?? 0) - (reportABefore?.count ?? 0), 2);
  assert.equal((reportB?.count ?? 0) - (reportBBefore?.count ?? 0), 1);

  const currentBucket = monthKey(NOW);
  const byBucket = new Map(after.monthlyDownloads.map((p) => [p.bucket, p.count]));
  const beforeBucket = new Map(before.monthlyDownloads.map((p) => [p.bucket, p.count]));
  assert.equal(delta(beforeBucket.get(currentBucket), byBucket.get(currentBucket)), 3);
});

test("newsletter analytics track status distribution (delta assertions)", async () => {
  const before = await getSubscriberAnalytics();

  const s1 = await db.subscriber.create({ data: { email: unique("sub1@example.com"), status: SubscriberStatus.SUBSCRIBED }, select: { id: true } });
  const s2 = await db.subscriber.create({ data: { email: unique("sub2@example.com"), status: SubscriberStatus.PENDING }, select: { id: true } });
  created.subscribers.push(s1.id, s2.id);

  const after = await getSubscriberAnalytics();

  assert.equal(delta(before.total, after.total), 2);

  const statusBefore = statusCounts(before.statusDistribution);
  const statusAfter = statusCounts(after.statusDistribution);
  assert.equal(delta(statusBefore.get(SubscriberStatus.SUBSCRIBED), statusAfter.get(SubscriberStatus.SUBSCRIBED)), 1);
  assert.equal(delta(statusBefore.get(SubscriberStatus.PENDING), statusAfter.get(SubscriberStatus.PENDING)), 1);

  const currentBucket = monthKey(NOW);
  const byBucket = new Map(after.monthlyGrowth.map((p) => [p.bucket, p.count]));
  const beforeBucket = new Map(before.monthlyGrowth.map((p) => [p.bucket, p.count]));
  assert.equal(delta(beforeBucket.get(currentBucket), byBucket.get(currentBucket)), 2);
});