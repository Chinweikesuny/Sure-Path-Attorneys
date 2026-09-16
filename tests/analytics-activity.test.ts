import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { AdminRole, AdminStatus, EnquiryStatus, PublishStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { getActivityDetail, listActivityActors, listActivityFeed } from "@/lib/analytics/activity";

/**
 * DB suite for the audit-backed Live Activity explorer.
 *
 * Pins the read model against REAL AuditLog rows: feed projection, category /
 * actor / action / date filters, public-vs-admin attribution, detail with
 * real `{from,to}` diffs and technical metadata, and actor enumeration. All
 * fixture audit rows are deleted on teardown.
 */

const SUFFIX = Date.now().toString(36);
const unique = (word: string) => `${word}-${SUFFIX}`;

const OLD_CREATED_AT = new Date(Date.now() - 10 * 86_400_000);

let adminId = "";
let editorId = "";
let teamId = "";
let categoryId = "";
let reportId = "";
let articleId = "";
let enquiryId = "";

const auditIds: string[] = [];
let publishedId = "";
let downloadedId = "";
let articleEventId = "";
let statusEventId = "";
let campaignEventId = "";
let mediaEventId = "";
let signInEventId = "";
let staleEventId = "";
let reportTitle = "";

before(async () => {
  const admin = await db.adminUser.create({
    data: {
      email: unique("activity-admin@example.com"),
      name: unique("Activity Admin"),
      role: AdminRole.SUPER_ADMIN,
      status: AdminStatus.ACTIVE,
      userId: null,
    },
    select: { id: true },
  });
  adminId = admin.id;

  const editor = await db.adminUser.create({
    data: {
      email: unique("activity-editor@example.com"),
      name: unique("Activity Editor"),
      role: AdminRole.EDITOR,
      status: AdminStatus.ACTIVE,
      userId: null,
    },
    select: { id: true },
  });
  editorId = editor.id;

  const team = await db.teamMember.create({
    data: {
      slug: unique("activity-author"),
      name: unique("Activity Author"),
      title: "Senior Associate",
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
    data: { slug: unique("activity-cat"), name: unique("Activity Category") },
    select: { id: true },
  });
  categoryId = category.id;

  const report = await db.monthlyReport.create({
    data: {
      slug: unique("activity-report"),
      title: unique("Activity fixture report"),
      issueLabel: unique("Sept 2026"),
      summary: "s",
      body: "b",
      authorId: teamId,
      status: PublishStatus.PUBLISHED,
    },
    select: { id: true },
  });
  reportId = report.id;

  const article = await db.article.create({
    data: {
      slug: unique("activity-insight"),
      title: unique("Activity fixture insight"),
      excerpt: "e",
      body: "b",
      authorId: teamId,
      categoryId,
      status: PublishStatus.PUBLISHED,
    },
    select: { id: true },
  });
  articleId = article.id;

  const enquiry = await db.enquiry.create({
    data: {
      name: unique("Activity Enquirer"),
      email: unique("activity-enquirer@example.com"),
      subject: unique("Activity fixture subject"),
      message: "m",
      status: EnquiryStatus.NEW,
      source: "website",
    },
    select: { id: true },
  });
  enquiryId = enquiry.id;

  const reportRow = await db.monthlyReport.findUnique({ where: { id: reportId }, select: { title: true, slug: true } });
  reportTitle = reportRow!.title;

  publishedId = (await db.auditLog.create({ data: { actorId: adminId, action: "REPORT_PUBLISHED", entityType: "MonthlyReport", entityId: reportId, metadata: { title: reportTitle, slug: reportRow!.slug } }, select: { id: true } })).id;
  auditIds.push(publishedId);

  downloadedId = (await db.auditLog.create({ data: { actorId: null, action: "REPORT_PDF_DOWNLOADED", entityType: "MonthlyReport", entityId: reportId, metadata: { title: reportTitle } }, select: { id: true } })).id;
  auditIds.push(downloadedId);

  articleEventId = (await db.auditLog.create({ data: { actorId: adminId, action: "ARTICLE_PUBLISHED", entityType: "Article", entityId: articleId, metadata: { status: "PUBLISHED" } }, select: { id: true } })).id;
  auditIds.push(articleEventId);

  statusEventId = (await db.auditLog.create({ data: { actorId: adminId, action: "ENQUIRY_STATUS_CHANGED", entityType: "Enquiry", entityId: enquiryId, metadata: { from: "NEW", to: "CONTACTED" }, ipAddress: "127.0.0.1", userAgent: "node:test" }, select: { id: true } })).id;
  auditIds.push(statusEventId);

  campaignEventId = (await db.auditLog.create({ data: { actorId: editorId, action: "CAMPAIGN_SENT", entityType: "Campaign", entityId: null, metadata: { title: unique("Activity campaign") } }, select: { id: true } })).id;
  auditIds.push(campaignEventId);

  mediaEventId = (await db.auditLog.create({ data: { actorId: adminId, action: "MEDIA_UPLOADED", entityType: "Media", entityId: null }, select: { id: true } })).id;
  auditIds.push(mediaEventId);

  signInEventId = (await db.auditLog.create({ data: { actorId: editorId, action: "ADMIN_SIGN_IN", entityType: "AdminUser", entityId: editorId }, select: { id: true } })).id;
  auditIds.push(signInEventId);

  staleEventId = (await db.auditLog.create({ data: { actorId: adminId, action: "SITE_SETTINGS_UPDATED", entityType: "SiteSettings", entityId: null, createdAt: OLD_CREATED_AT }, select: { id: true } })).id;
  auditIds.push(staleEventId);
});

after(async () => {
  await db.auditLog.deleteMany({ where: { id: { in: auditIds } } });
  await db.enquiry.deleteMany({ where: { id: enquiryId } });
  await db.article.deleteMany({ where: { id: articleId } });
  await db.monthlyReport.deleteMany({ where: { id: reportId } });
  await db.category.deleteMany({ where: { id: categoryId } });
  await db.teamMember.deleteMany({ where: { id: teamId } });
  await db.adminUser.deleteMany({ where: { id: { in: [adminId, editorId] } } });
});

function idsOf(items: { id: string }[]): Set<string> {
  return new Set(items.map((item) => item.id));
}

test("listActivityFeed returns a sorted, complete projection of the audit trail", async () => {
  const { items, generatedAt } = await listActivityFeed({}, { limit: 50 });

  assert.match(generatedAt, /T/);
  const ours = items.filter((item) => auditIds.includes(item.id));
  const expectedRecent = auditIds.filter((id) => id !== staleEventId);
  assert.deepEqual(idsOf(ours), new Set(expectedRecent), "every recent fixture event is surfaced");

  for (const item of ours) {
    assert.ok(item.action && item.actionLabel, "action + label present");
    assert.ok(item.source, "category present");
    assert.match(item.at, /T/);
    assert.ok(item.resource, "resource object present");
  }
  for (let i = 1; i < items.length; i++) {
    assert.ok(items[i - 1].at >= items[i].at, "feed is newest-first");
  }
});

test("category filter narrows to the mapped feed sections", async () => {
  const { items } = await listActivityFeed({ category: "reports" }, { limit: 50 });
  const ours = idsOf(items.filter((item) => auditIds.includes(item.id)));
  assert.deepEqual(ours, new Set([publishedId, downloadedId]));

  const content = await listActivityFeed({ category: "content" }, { limit: 50 });
  assert.deepEqual(idsOf(content.items.filter((item) => auditIds.includes(item.id))), new Set([articleEventId]));

  const media = await listActivityFeed({ category: "media" }, { limit: 50 });
  assert.deepEqual(idsOf(media.items.filter((item) => auditIds.includes(item.id))), new Set([mediaEventId]));

  const admin = await listActivityFeed({ category: "administration" }, { limit: 50 });
  assert.ok(idsOf(admin.items).has(signInEventId), "sign-in lands in administration");

  const careers = await listActivityFeed({ category: "careers" }, { limit: 50 });
  assert.deepEqual(idsOf(careers.items.filter((item) => auditIds.includes(item.id))), new Set());
});

test("actor, action and date filters narrow the trail without inventing rows", async () => {
  const byAction = await listActivityFeed({ action: "REPORT_PDF_DOWNLOADED" }, { limit: 50 });
  assert.deepEqual(new Set([...idsOf(byAction.items)].filter((id) => auditIds.includes(id))), new Set([downloadedId]));

  const byActor = await listActivityFeed({ actorId: editorId }, { limit: 50 });
  assert.deepEqual(idsOf(byActor.items.filter((item) => auditIds.includes(item.id))), new Set([campaignEventId, signInEventId]));

  const since = await listActivityFeed({ from: new Date(Date.now() - 5 * 86_400_000) }, { limit: 50 });
  assert.ok(!idsOf(since.items).has(staleEventId), "stale event excluded by date bound");
  assert.ok(idsOf(since.items).has(publishedId), "fresh event included by date bound");
});

test("the public download is never attributed to an administrator", async () => {
  const { items } = await listActivityFeed({}, { limit: 50 });
  const download = items.find((item) => item.id === downloadedId);
  assert.ok(download);
  assert.equal(download.actor, null);
  assert.equal(download.source, "reports");
  assert.match(download.action, /REPORT_PDF_DOWNLOADED/);

  const detail = await getActivityDetail(downloadedId);
  assert.ok(detail);
  assert.equal(detail.actor, null);
  assert.match(detail.description, /^A visitor downloaded the /);
  assert.match(detail.description, /monthly report/i);
  assert.ok(detail.description.includes(reportTitle));
});

test("getActivityDetail resolves names, real diffs and redacted technical data", async () => {
  const published = await getActivityDetail(publishedId);
  assert.ok(published);
  assert.equal(published.actor?.id, adminId);
  assert.equal(published.resource?.name, reportTitle);
  assert.deepEqual(published.changes, []);

  const status = await getActivityDetail(statusEventId);
  assert.ok(status);
  assert.equal(status.resource?.typeLabel, "enquiry");
  assert.match(status.resource?.name ?? "", /Activity fixture subject/);
  assert.deepEqual(status.changes, [
    { field: "status", label: "Status", previousValue: "NEW", newValue: "CONTACTED" },
  ]);
  assert.ok(status.technical);
  assert.equal(status.technical.ipAddress, "127.0.0.1");
  assert.equal(status.technical.userAgent, "node:test");
  assert.ok(status.technical.entityId === enquiryId);
  assert.ok(status.technical.metadata.some((entry) => entry.key === "from"));

  const article = await getActivityDetail(articleEventId);
  assert.ok(article);
  assert.match(article.resource?.name ?? "", /Activity fixture insight/);

  const bare = await getActivityDetail(mediaEventId);
  assert.ok(bare);
  assert.equal(bare.resource?.name, null);
  assert.equal(bare.resource?.typeLabel, "media");
  assert.ok(bare.changes.length === 0);
});

test("getActivityDetail returns null for an unknown audit id", async () => {
  assert.equal(await getActivityDetail(unique("nope")), null);
});

test("listActivityActors enumerates real administrators with audit history", async () => {
  const actors = await listActivityActors();
  const names = new Set(actors.map((actor) => actor.name));
  assert.ok(names.has(unique("Activity Admin")));
  assert.ok(names.has(unique("Activity Editor")));
  assert.ok(actors.every((actor) => actor.name.length > 0));
});