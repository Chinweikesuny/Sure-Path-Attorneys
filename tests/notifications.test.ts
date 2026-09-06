import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { AdminNotificationType, AdminRole, AdminStatus } from "@prisma/client";
import { db } from "@/lib/db";
import {
  isAdminNotificationType,
  notificationDescription,
  notificationHref,
  notificationKindLabel,
  parseNotificationPayload,
  truncateLabel,
  type AdminNotificationPayload,
} from "@/lib/notifications/types";
import {
  activeAdminIdsWithPermission,
  countUnreadNotifications,
  createAdminNotifications,
  dismissNotification,
  listAdminNotifications,
  markNotificationRead,
} from "@/lib/notifications/service";
import {
  buildApplicationAcknowledgementMessage,
  buildApplicationFirmMessage,
  type ApplicationNotificationInput,
} from "@/lib/email/application-messages";
import { buildEnquiryAssignmentMessage } from "@/lib/email/assignment-messages";
import { adminUrl, siteBaseUrl } from "@/lib/email/links";

/**
 * Phase 19 — notifications. Pure template/payload tests need no DB; the
 * service tests use real rows exactly like search.test.ts: unique ids, and
 * cleanup that deletes ONLY what this suite created. Each stateful DB test
 * uses its OWN dedicated administrator so unread counts never accumulate
 * across shared fixtures.
 */

const SUFFIX = Date.now().toString(36);
const unique = (word: string) => `${word}-${SUFFIX}`;

function appInput(overrides: Partial<ApplicationNotificationInput> = {}): ApplicationNotificationInput {
  return {
    applicationId: unique("app"),
    jobTitle: unique("Paralegal"),
    applicantName: unique("Ayo Lawal"),
    applicantEmail: `${unique("applicant")}@example.com`,
    submittedAt: new Date("2026-08-15T10:00:00Z"),
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// Pure: notification types, payload parsing, links.
// ---------------------------------------------------------------------------

test("isAdminNotificationType accepts exactly the three Phase 19 kinds", () => {
  assert.ok(
    [AdminNotificationType.ENQUIRY_ASSIGNED, AdminNotificationType.APPLICATION_SUBMITTED, AdminNotificationType.REPORT_LEAD_CAPTURED].every(isAdminNotificationType),
  );
  assert.ok(!isAdminNotificationType("ENQUIRY_RECEIVED"));
  assert.ok(!isAdminNotificationType("NEWSLETTER_SUBSCRIBED"));
  assert.ok(!isAdminNotificationType(undefined));
  assert.ok(!isAdminNotificationType(42));
});

test("truncateLabel collapses whitespace, trims and never splits surrogate pairs", () => {
  assert.equal(truncateLabel("  a   b  ", 100), "a b");
  assert.equal(truncateLabel("x".repeat(120), 80).length, 81);
  assert.ok(truncateLabel("x".repeat(120), 80).endsWith("…"));
  assert.equal(truncateLabel("short", 80), "short");
  // An emoji at the cut boundary must survive whole (no split surrogate pair).
  const withEmoji = `a${"b".repeat(78)}😀c`;
  const cut = truncateLabel(withEmoji, 80);
  assert.ok(!cut.includes("\uFFFD"), "must not contain a replacement character");
});

test("kind labels and admin hrefs cover every Phase 19 kind", () => {
  assert.equal(notificationKindLabel(AdminNotificationType.ENQUIRY_ASSIGNED), "Enquiry assignment");
  assert.equal(notificationKindLabel(AdminNotificationType.APPLICATION_SUBMITTED), "New job application");
  assert.equal(notificationKindLabel(AdminNotificationType.REPORT_LEAD_CAPTURED), "New report lead");

  assert.equal(notificationHref(AdminNotificationType.ENQUIRY_ASSIGNED, "e1"), "/admin/enquiries/e1");
  assert.equal(notificationHref(AdminNotificationType.APPLICATION_SUBMITTED, "a1"), "/admin/careers/applications/a1");
  assert.equal(notificationHref(AdminNotificationType.REPORT_LEAD_CAPTURED, "r1"), "/admin/reports/r1/leads");
});

test("parseNotificationPayload round-trips valid rows and rejects corrupt ones", () => {
  const enquiry: AdminNotificationPayload = {
    type: AdminNotificationType.ENQUIRY_ASSIGNED,
    enquiryId: unique("e"),
    name: unique("name"),
    assignedByName: unique("actor"),
    assignedToName: unique("assignee"),
  };
  assert.deepEqual(
    parseNotificationPayload({ type: enquiry.type, payload: enquiry }),
    enquiry,
  );
  const application: AdminNotificationPayload = {
    type: AdminNotificationType.APPLICATION_SUBMITTED,
    applicationId: unique("a"),
    jobTitle: unique("job"),
    applicantName: unique("applicant"),
  };
  assert.deepEqual(
    parseNotificationPayload({ type: application.type, payload: application }),
    application,
  );
  const lead: AdminNotificationPayload = {
    type: AdminNotificationType.REPORT_LEAD_CAPTURED,
    reportId: unique("r"),
    reportTitle: unique("title"),
    leadName: unique("lead"),
  };
  assert.deepEqual(
    parseNotificationPayload({ type: lead.type, payload: lead }),
    lead,
  );

  assert.equal(
    parseNotificationPayload({ type: enquiry.type, payload: { ...enquiry, type: AdminNotificationType.APPLICATION_SUBMITTED } }),
    null,
    "a payload whose kind field mismatches the row must be rejected",
  );
  assert.equal(
    parseNotificationPayload({ type: enquiry.type, payload: { enquiryId: "x" } }),
    null,
    "a payload missing required fields must be rejected",
  );
  assert.equal(
    parseNotificationPayload({ type: enquiry.type, payload: "not-an-object" }),
    null,
  );
  assert.equal(
    parseNotificationPayload({ type: enquiry.type, payload: null }),
    null,
  );
});

test("notificationDescription falls back to generic text for unusable payloads", () => {
  const ok = notificationDescription({
    type: AdminNotificationType.APPLICATION_SUBMITTED,
    payload: { type: AdminNotificationType.APPLICATION_SUBMITTED, applicationId: "a", jobTitle: "Job", applicantName: "Name" },
  });
  assert.equal(ok, "Name applied for Job.");

  const fallback = notificationDescription({
    type: AdminNotificationType.ENQUIRY_ASSIGNED,
    payload: null,
  });
  assert.equal(fallback, "An enquiry was assigned to you.");
});

// ---------------------------------------------------------------------------
// Pure: email templates.
// ---------------------------------------------------------------------------

test("firm application notification names the position and links to the admin view", () => {
  const input = appInput();
  const message = buildApplicationFirmMessage(input);
  assert.ok(message.subject.includes(input.jobTitle));
  assert.ok(message.text.includes(input.applicantName));
  assert.ok(message.text.includes(input.jobTitle));
  assert.ok(
    message.text.includes(adminUrl(`careers/applications/${input.applicationId}`)),
    "must carry the admin application link",
  );
});

test("applicant acknowledgement never leaks admin routes, ids or storage links", () => {
  const input = appInput();
  const message = buildApplicationAcknowledgementMessage(input);
  assert.ok(message.subject.includes(input.jobTitle));
  assert.ok(!message.text.includes("/admin"), "must not reference the admin area");
  assert.ok(!message.text.includes(input.applicationId), "must not carry the internal application id");
  assert.ok(!/\.pdf/i.test(message.text), "must not reference CV/storage files");
  assert.ok(!message.text.includes("https://"), "must not contain absolute URLs");
});

test("assignment email carries the enquiry link and submitter summary only", () => {
  const message = buildEnquiryAssignmentMessage({
    to: `${unique("assignee")}@example.com`,
    enquiryId: unique("enquiry"),
    name: unique("submitter"),
    assignedByName: unique("manager"),
    assignedToName: unique("assignee"),
    assignedAt: new Date("2026-08-15T12:00:00Z"),
  });
  assert.ok(message.subject.includes("assigned to you"));
  assert.ok(message.text.includes(unique("submitter")));
  assert.ok(
    message.text.includes(adminUrl(`enquiries/${unique("enquiry")}`)),
    "must carry the admin enquiry link",
  );
});

test("adminUrl builds absolute admin links from the configured public origin", () => {
  const base = siteBaseUrl();
  assert.equal(adminUrl("notifications"), `${base}/admin/notifications`);
  assert.equal(adminUrl("/enquiries/abc"), `${base}/admin/enquiries/abc`);
  assert.ok(base.startsWith("http"));
});

// ---------------------------------------------------------------------------
// DB-backed: service behaviour.
// ---------------------------------------------------------------------------

const created = {
  admins: [] as string[],
  notifications: [] as string[],
};

async function cleanup() {
  await db.adminNotification.deleteMany({ where: { id: { in: created.notifications } } });
  await db.adminUser.deleteMany({ where: { id: { in: created.admins } } });
}

let adminSeq = 0;
async function createAdmin(role: AdminRole, status: AdminStatus) {
  const email = unique(`${role}_${status}_${(adminSeq += 1)}`);
  const admin = await db.adminUser.create({
    data: { email, name: unique(`${role} ${status}`), role, status },
    select: { id: true, email: true },
  });
  created.admins.push(admin.id);
  return admin;
}

let activeA: { id: string; email: string };
let activeB: { id: string; email: string };
let inactiveC: { id: string; email: string };

before(async () => {
  activeA = await createAdmin(AdminRole.SUPER_ADMIN, AdminStatus.ACTIVE);
  activeB = await createAdmin(AdminRole.ADMIN, AdminStatus.ACTIVE);
  inactiveC = await createAdmin(AdminRole.EDITOR, AdminStatus.INVITED);
});

after(async () => {
  await cleanup();
});

function payloadFor(
  type: AdminNotificationPayload["type"],
  entityId: string,
): AdminNotificationPayload {
  switch (type) {
    case AdminNotificationType.ENQUIRY_ASSIGNED:
      return { type, enquiryId: entityId, name: unique("enquirer"), assignedByName: unique("actor"), assignedToName: unique("assignee") };
    case AdminNotificationType.APPLICATION_SUBMITTED:
      return { type, applicationId: entityId, jobTitle: unique("role"), applicantName: unique("name") };
    case AdminNotificationType.REPORT_LEAD_CAPTURED:
      return { type, reportId: entityId, reportTitle: unique("report"), leadName: unique("name") };
  }
}

test("createAdminNotifications returns the number of rows actually created", async () => {
  const entityId = unique("app");
  const direct = await createAdminNotifications({
    type: AdminNotificationType.APPLICATION_SUBMITTED,
    entityType: "JobApplication",
    entityId,
    toAdminIds: [activeA.id, activeB.id],
    payload: payloadFor(AdminNotificationType.APPLICATION_SUBMITTED, entityId),
  });
  assert.equal(direct, 2, "two recipients -> two rows");

  const rows = await db.adminNotification.findMany({
    where: { entityId, toAdminId: { in: created.admins } },
    select: { id: true },
  });
  created.notifications.push(...rows.map((n) => n.id));
  assert.equal(rows.length, 2);
});

test("createAdminNotifications rejects unknown kinds as a no-op", async () => {
  const entityId = unique("badkind");
  const count = await createAdminNotifications({
    type: "NOT_A_KIND" as unknown as AdminNotificationType,
    entityType: "Enquiry",
    entityId,
    toAdminIds: [activeA.id],
    payload: payloadFor(AdminNotificationType.ENQUIRY_ASSIGNED, entityId),
  });
  assert.equal(count, 0);
  assert.equal(await db.adminNotification.count({ where: { entityId } }), 0);
});

test("explicit recipients are written even for inactive admins; unknown admins never are", async () => {
  const entityId = unique("explicit");
  // Explicit targeting writes for the INVITED admin too (it is the broadcast
  // helper, not create, that filters by status).
  const createdCount = await createAdminNotifications({
    type: AdminNotificationType.ENQUIRY_ASSIGNED,
    entityType: "Enquiry",
    entityId,
    toAdminIds: [activeA.id, inactiveC.id],
    payload: payloadFor(AdminNotificationType.ENQUIRY_ASSIGNED, entityId),
  });
  assert.equal(createdCount, 2);

  const rows = await db.adminNotification.findMany({
    where: { entityId },
    select: { id: true, toAdminId: true },
  });
  created.notifications.push(...rows.map((n) => n.id));
  assert.deepEqual(
    rows.map((n) => n.toAdminId).sort(),
    [activeA.id, inactiveC.id].sort(),
  );

  // The unread badge is scoped: the newly targeted invited admin sees it, and
  // an administrator never addressed by the suite sees nothing.
  assert.equal(await countUnreadNotifications(inactiveC.id), 1);
  assert.equal(await countUnreadNotifications(unique("stranger")), 0);
});

test("activeAdminIdsWithPermission returns ACTIVE admins only", async () => {
  const ids = await activeAdminIdsWithPermission("CAREER_EDIT");
  assert.ok(ids.includes(activeA.id), "active admin must receive");
  assert.ok(ids.includes(activeB.id), "active admin must receive");
  assert.ok(!ids.includes(inactiveC.id), "invited (inactive) admin must not receive");
});

test("repeat create with the same eventKey is idempotent per recipient", async () => {
  const entityId = unique("idem");
  const eventKey = `application:${entityId}`;
  const first = await createAdminNotifications({
    type: AdminNotificationType.APPLICATION_SUBMITTED,
    entityType: "JobApplication",
    entityId,
    toAdminIds: [activeA.id, activeB.id],
    payload: payloadFor(AdminNotificationType.APPLICATION_SUBMITTED, entityId),
    eventKey,
  });
  assert.equal(first, 2);

  const again = await createAdminNotifications({
    type: AdminNotificationType.APPLICATION_SUBMITTED,
    entityType: "JobApplication",
    entityId,
    toAdminIds: [activeA.id, activeB.id],
    payload: payloadFor(AdminNotificationType.APPLICATION_SUBMITTED, entityId),
    eventKey,
  });
  assert.equal(again, 0, "a retry may not double-notify");

  const rows = await db.adminNotification.findMany({
    where: { entityId, toAdminId: { in: created.admins } },
    select: { id: true, toAdminId: true },
  });
  created.notifications.push(...rows.map((n) => n.id));
  assert.equal(rows.length, 2, "one row per recipient, never more");
});

test("mark read enforces ownership and is idempotent", async () => {
  const reader = await createAdmin(AdminRole.EDITOR, AdminStatus.ACTIVE);
  const entityId = unique("read");
  await createAdminNotifications({
    type: AdminNotificationType.ENQUIRY_ASSIGNED,
    entityType: "Enquiry",
    entityId,
    toAdminIds: [reader.id],
    payload: payloadFor(AdminNotificationType.ENQUIRY_ASSIGNED, entityId),
  });
  const [row] = await db.adminNotification.findMany({ where: { entityId }, select: { id: true } });
  created.notifications.push(row.id);

  assert.equal(await countUnreadNotifications(reader.id), 1);

  const foreign = await markNotificationRead(activeB.id, row.id);
  assert.equal(foreign.ok, false, "another admin may not read it for the owner");
  assert.equal(await countUnreadNotifications(reader.id), 1, "still unread");

  const own = await markNotificationRead(reader.id, row.id);
  assert.equal(own.ok, true);
  assert.equal(await countUnreadNotifications(reader.id), 0);

  const again = await markNotificationRead(reader.id, row.id);
  assert.equal(again.ok, true, "re-reading a read notification is a no-op success");
});

test("dismiss removes a notification from the active feed but never deletes it", async () => {
  const dismisser = await createAdmin(AdminRole.ADMIN, AdminStatus.ACTIVE);
  const entityId = unique("dismiss");
  await createAdminNotifications({
    type: AdminNotificationType.APPLICATION_SUBMITTED,
    entityType: "JobApplication",
    entityId,
    toAdminIds: [dismisser.id],
    payload: payloadFor(AdminNotificationType.APPLICATION_SUBMITTED, entityId),
  });
  const [row] = await db.adminNotification.findMany({ where: { entityId }, select: { id: true } });
  created.notifications.push(row.id);

  const feed = await listAdminNotifications(dismisser.id);
  assert.ok(feed.items.some((n) => n.id === row.id));

  const foreign = await dismissNotification(activeA.id, row.id);
  assert.equal(foreign.ok, false, "only the owner may dismiss");

  const own = await dismissNotification(dismisser.id, row.id);
  assert.equal(own.ok, true);

  const after = await listAdminNotifications(dismisser.id);
  assert.ok(!after.items.some((n) => n.id === row.id), "dismissed rows leave the feed");

  const persisted = await db.adminNotification.findUnique({ where: { id: row.id }, select: { dismissedAt: true } });
  assert.ok(persisted && persisted.dismissedAt, "the row itself is preserved for audit/forensics");
});

test("list supports the unread filter and excludes dismissed rows", async () => {
  const filt = await createAdmin(AdminRole.SUPER_ADMIN, AdminStatus.ACTIVE);
  const entityIdA = unique("filter-a");
  const entityIdB = unique("filter-b");
  await createAdminNotifications({
    type: AdminNotificationType.REPORT_LEAD_CAPTURED,
    entityType: "MonthlyReport",
    entityId: entityIdA,
    toAdminIds: [filt.id],
    payload: payloadFor(AdminNotificationType.REPORT_LEAD_CAPTURED, entityIdA),
  });
  await createAdminNotifications({
    type: AdminNotificationType.REPORT_LEAD_CAPTURED,
    entityType: "MonthlyReport",
    entityId: entityIdB,
    toAdminIds: [filt.id],
    payload: payloadFor(AdminNotificationType.REPORT_LEAD_CAPTURED, entityIdB),
  });
  const rows = await db.adminNotification.findMany({
    where: { entityId: { in: [entityIdA, entityIdB] } },
    select: { id: true },
  });
  created.notifications.push(...rows.map((n) => n.id));

  await markNotificationRead(filt.id, rows[0].id);

  const unreadOnly = await listAdminNotifications(filt.id, { onlyUnread: true });
  assert.equal(unreadOnly.total, 1);
  assert.equal(unreadOnly.items[0].id, rows[1].id);

  const allActive = await listAdminNotifications(filt.id);
  assert.equal(allActive.total, 2);
  assert.ok(allActive.items.every((n) => !n.dismissedAt));

  const clamped = await listAdminNotifications(filt.id, { page: 0 });
  assert.equal(clamped.page, 1);
});

test("createAdminNotifications is a safe no-op for empty recipient sets", async () => {
  const count = await createAdminNotifications({
    type: AdminNotificationType.ENQUIRY_ASSIGNED,
    entityType: "Enquiry",
    entityId: unique("noop"),
    toAdminIds: [],
    payload: payloadFor(AdminNotificationType.ENQUIRY_ASSIGNED, unique("noop")),
  });
  assert.equal(count, 0);
});