import { test } from "node:test";
import assert from "node:assert/strict";
import {
  actionCategory,
  actionVerb,
  buildDescription,
  deriveChanges,
  flattenMetadata,
  prettyValue,
  redactMetadata,
} from "@/lib/analytics/activity-shape";

/**
 * Unit suite for the pure Live Activity shapers (audit-backed feed).
 *
 * These helpers only ever render what the AuditLog already recorded: category
 * mapping is derived from the stored action + entity, human verbs map stored
 * actions, and before/after diffs come exclusively from real `{from, to}`
 * metadata — nothing here invents transitions or events.
 */

test("actionCategory maps stored actions to their feed categories", () => {
  assert.equal(actionCategory("ADMIN_SIGN_IN", "AdminUser"), "administration");
  assert.equal(actionCategory("SITE_SETTINGS_UPDATED", "SiteSettings"), "administration");
  assert.equal(actionCategory("NOTIFICATION_READ", "AdminNotification"), "administration");
  assert.equal(actionCategory("REPORT_PUBLISHED", "MonthlyReport"), "reports");
  assert.equal(actionCategory("REPORT_PDF_DOWNLOADED", "MonthlyReport"), "reports");
  assert.equal(actionCategory("MEDIA_UPLOADED", "Media"), "media");
  assert.equal(actionCategory("ENQUIRY_STATUS_CHANGED", "Enquiry"), "enquiries");
  assert.equal(actionCategory("ENQUIRY_NOTE_ADDED", "EnquiryNote"), "enquiries");
  assert.equal(actionCategory("ARTICLE_PUBLISHED", "Article"), "content");
  assert.equal(actionCategory("TEAM_MEMBER_CREATED", "TeamMember"), "content");
  assert.equal(actionCategory("SUBSCRIBER_UNSUBSCRIBED", "Subscriber"), "newsletter");
  assert.equal(actionCategory("JOB_CLOSED", "Job"), "careers");
  assert.equal(actionCategory("APPLICATION_STATUS_CHANGED", "JobApplication"), "careers");
  assert.equal(actionCategory("DIARY_EVENT_COMPLETED", "CalendarEvent"), "legalOperations");
  assert.equal(actionCategory("MATTER_TASK_STATUS_CHANGED", "Activity"), "legalOperations");
  assert.equal(actionCategory("PASSWORD_SET", "AdminUser"), "administration");
  assert.equal(actionCategory("MYSTERY_EVENT", "Facility"), "administration");
});

test("actionVerb maps stored actions to natural past-tense verbs", () => {
  assert.equal(actionVerb("REPORT_PUBLISHED"), "published");
  assert.equal(actionVerb("MEDIA_UPLOADED"), "uploaded");
  assert.equal(actionVerb("MEDIA_DELETED"), "removed");
  assert.equal(actionVerb("ENQUIRY_STATUS_CHANGED"), "changed the status of");
  assert.equal(actionVerb("ADMIN_ROLE_CHANGED"), "changed the role of");
  assert.equal(actionVerb("MEDIA_SIGNED_URL_GENERATED"), "generated a signed URL for");
  assert.equal(actionVerb("ENQUIRY_NOTE_ADDED"), "added a note to");
  assert.equal(actionVerb("ADMIN_SIGN_OUT"), "signed out");
  assert.equal(actionVerb("DIARY_EVENT_COMPLETED"), "completed");
  assert.equal(actionVerb("CUSTOM_EVENT"), "custom event");
});

test("buildDescription attributes actions to their real actor", () => {
  assert.equal(
    buildDescription({ actorName: "Ada Admin", action: "ARTICLE_PUBLISHED", entityLabel: "Article", resourceName: "Landmark Ruling" }),
    "Ada Admin published the Article Landmark Ruling.",
  );
  assert.equal(
    buildDescription({ actorName: null, action: "REPORT_PDF_DOWNLOADED", entityLabel: "Monthly Report", resourceName: "The Regulatory Horizon" }),
    "A visitor downloaded the Monthly Report The Regulatory Horizon.",
  );
  assert.equal(
    buildDescription({ actorName: "Ada Admin", action: "ENQUIRY_STATUS_CHANGED", entityLabel: "Enquiry", resourceName: "Corporate retainer" }),
    "Ada Admin changed the status of Enquiry Corporate retainer.",
  );
  assert.equal(
    buildDescription({ actorName: null, action: "PASSWORD_RESET_COMPLETED", entityLabel: "Administrator", resourceName: "Ada Admin" }),
    "The system completed a password reset for the Administrator Ada Admin.",
  );
});

test("deriveChanges only emits diffs the trail actually recorded", () => {
  assert.deepEqual(deriveChanges("ENQUIRY_STATUS_CHANGED", { from: "NEW", to: "CONTACTED" }), [
    { field: "status", label: "Status", previousValue: "NEW", newValue: "CONTACTED" },
  ]);
  assert.deepEqual(deriveChanges("ADMIN_ROLE_CHANGED", { from: "EDITOR", to: "SUPER_ADMIN" }), [
    { field: "role", label: "Role", previousValue: "EDITOR", newValue: "SUPER ADMIN" },
  ]);
  assert.deepEqual(deriveChanges("MEDIA_VISIBILITY_CHANGED", { from: "PRIVATE", to: "PUBLIC" }), [
    { field: "visibility", label: "Visibility", previousValue: "PRIVATE", newValue: "PUBLIC" },
  ]);
  assert.deepEqual(deriveChanges("REPORT_PUBLISHED", { from: "DRAFT" }), [
    { field: "status", label: "Status", previousValue: "DRAFT", newValue: "" },
  ]);
  assert.deepEqual(deriveChanges("REPORT_PUBLISHED", { title: "Only a title" }), []);
  assert.deepEqual(deriveChanges("REPORT_PUBLISHED", null), []);
});

test("redactMetadata and flattenMetadata never leak secrets to the client", () => {
  const meta = {
    title: "Cap Ex report",
    objectKey: "reports/2026-09.pdf",
    token: "abc123",
    recipientToken: "xyz",
    passwordHash: "hash",
    jobId: "job_1",
  };
  const redacted = redactMetadata(meta);
  assert.deepEqual(Object.keys(redacted).sort(), ["jobId", "title"]);
  assert.equal("objectKey" in redacted, false);

  const flat = flattenMetadata(meta);
  assert.deepEqual(flat, [
    { key: "title", value: "Cap Ex report" },
    { key: "jobId", value: "job_1" },
  ]);

  assert.equal(flattenMetadata({ nested: { a: 1 } })[0].value, '{"a":1}');
  assert.deepEqual(flattenMetadata(null), []);
});

test("prettyValue renders readable labels from stored codes", () => {
  assert.equal(prettyValue("SUPER_ADMIN"), "SUPER ADMIN");
  assert.equal(prettyValue("NEW"), "NEW");
  assert.equal(prettyValue(""), "");
});