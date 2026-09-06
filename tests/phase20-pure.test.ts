import { test } from "node:test";
import assert from "node:assert/strict";
import { AdminRole } from "@prisma/client";
import {
  averageMs,
  elapsedDays,
  fillMonthSeries,
  followUpOutcome,
  formatDurationMs,
  monthKey,
  monthSeriesSpan,
  monthSpanLength,
  percentage,
  toStatusPoints,
} from "@/lib/admin/analytics-helpers";
import { canTransitionEnquiryStatus, looksLikeSpam, type PublicEnquiryDraft } from "@/lib/admin/enquiry-form";
import { PERMISSIONS, hasPermission, rolePermissions, canManageRole } from "@/lib/auth/rbac";
import type { AuditAction } from "@/lib/auth/audit";
import { auditActionLabel } from "@/lib/admin/format";

/**
 * Phase 20 — pure unit suite (no DB). Covers the analytics math, the enquiry
 * workflow + spam guards and the RBAC expectations the analytics page relies on
 * (permission-derived panels: no ANALYTICS_ permission exists — the hub reuses
 * existing content grants).
 */

// ---------------------------------------------------------------------------
// Analytics helpers.
// ---------------------------------------------------------------------------

test("monthKey produces canonical YYYY-MM keys in UTC", () => {
  assert.equal(monthKey(new Date("2026-08-15T00:00:00Z")), "2026-08");
  assert.equal(monthKey(new Date("2026-01-31T23:30:00Z")), "2026-01");
  assert.equal(monthKey("2026-12-01T00:00:00Z"), "2026-12");
});

test("monthSpanLength counts calendar months inclusively", () => {
  assert.equal(monthSpanLength("2026-01", "2026-01"), 1);
  assert.equal(monthSpanLength("2026-01", "2026-12"), 12);
  assert.equal(monthSpanLength("2025-11", "2026-02"), 4);
  assert.equal(monthSpanLength("2026-02", "2025-11"), -2, "reversed span signs negative");
});

test("fillMonthSeries zero-fills gaps and spans year boundaries", () => {
  const filled = fillMonthSeries(
    [{ bucket: "2026-01", count: 3 }, { bucket: "2026-04", count: 1 }],
    "2025-12",
    "2026-02",
  );
  assert.deepEqual(filled, [
    { bucket: "2025-12", count: 0 },
    { bucket: "2026-01", count: 3 },
    { bucket: "2026-02", count: 0 },
  ]);

  const reversed = fillMonthSeries([], "2026-02", "2025-11");
  assert.deepEqual(reversed, [], "a reversed/invalid span yields no buckets");
});

test("monthSeriesSpan covers exactly the trailing N calendar months", () => {
  const now = new Date("2026-08-15T12:00:00Z");
  const span = monthSeriesSpan(12, now);
  assert.equal(span.end, "2026-08");
  assert.equal(span.start, "2025-09");
  assert.equal(monthSpanLength(span.start, span.end), 12);

  const one = monthSeriesSpan(1, now);
  assert.deepEqual(one, { start: "2026-08", end: "2026-08" });
});

test("averageMs is null for empty input, mean otherwise", () => {
  assert.equal(averageMs([]), null);
  assert.equal(averageMs([1000, 2000, 3000]), 2000);
});

test("elapsedDays floors whole calendar days (UTC)", () => {
  assert.equal(elapsedDays(new Date("2026-08-01T00:00:00Z"), new Date("2026-08-03T23:59:00Z")), 2);
  assert.equal(elapsedDays(new Date("2026-08-03T12:00:00Z"), new Date("2026-08-03T13:00:00Z")), 0);
  assert.equal(elapsedDays("2026-08-01T00:00:00Z", "2026-08-01T00:00:00Z"), 0);
});

test("formatDurationMs renders days/hours/minutes compactly", () => {
  assert.equal(formatDurationMs(45 * 60 * 1000), "45m");
  assert.equal(formatDurationMs(0), "0m");
  assert.equal(formatDurationMs(2 * 86_400_000 + 3 * 3_600_000), "2d 3h");
  assert.equal(formatDurationMs(61 * 60 * 1000), "1h 1m");
});

test("followUpOutcome classifies against the supplied today", () => {
  const now = new Date("2026-08-20T15:00:00Z");
  assert.equal(followUpOutcome(null, now), "none");
  assert.equal(followUpOutcome(new Date("2026-08-19T00:00:00Z"), now), "overdue");
  assert.equal(followUpOutcome(new Date("2026-08-19T23:59:00Z"), now), "overdue", "any time yesterday");
  assert.equal(followUpOutcome(new Date("2026-08-20T00:00:00Z"), now), "due-today");
  assert.equal(followUpOutcome(new Date("2026-08-21T00:00:00Z"), now), "scheduled");
  assert.equal(followUpOutcome("2026-08-20T10:00:00Z", now), "due-today", "string input accepted");
});

test("percentage guards zero denominators", () => {
  assert.equal(percentage(1, 0), null);
  assert.equal(percentage(0, 0), null);
  assert.equal(percentage(1, 2), 50);
  assert.equal(percentage(1, 3), 33, "rounds to nearest whole");
});

test("toStatusPoints maps groupBy counts and sorts descending", () => {
  const points = toStatusPoints([
    { status: "NEW", _count: { _all: 2 } },
    { status: "SPAM", _count: { _all: 9 } },
    { status: "CLOSED", _count: { _all: 4 } },
  ]);
  assert.deepEqual(points, [
    { status: "SPAM", count: 9 },
    { status: "CLOSED", count: 4 },
    { status: "NEW", count: 2 },
  ]);
});

// ---------------------------------------------------------------------------
// Enquiry workflow: transition graph + spam heuristic.
// ---------------------------------------------------------------------------

test("canTransitionEnquiryStatus enforces the full workflow graph", () => {
  const expected: [string, string, string][] = [
    // NEW
    ["NEW", "IN_REVIEW", "open for review"],
    ["NEW", "RESPONDED", "direct answer"],
    ["NEW", "CLOSED", "close unanswered"],
    ["NEW", "SPAM", "mark spam"],
    // IN_REVIEW
    ["IN_REVIEW", "RESPONDED", "answer"],
    ["IN_REVIEW", "CLOSED", "close"],
    ["IN_REVIEW", "SPAM", "mark spam"],
    ["IN_REVIEW", "NEW", "un-review"],
    // RESPONDED
    ["RESPONDED", "CLOSED", "close after answer"],
    ["RESPONDED", "IN_REVIEW", "re-open to review"],
    ["RESPONDED", "SPAM", "retro-spam"],
    // CLOSED
    ["CLOSED", "NEW", "re-open as new"],
    ["CLOSED", "IN_REVIEW", "re-open to review"],
    ["CLOSED", "SPAM", "retro-spam"],
    // SPAM
    ["SPAM", "NEW", "false positive -> restored"],
    ["SPAM", "CLOSED", "close spam"],
  ];
  for (const [from, to, why] of expected) {
    assert.ok(canTransitionEnquiryStatus(from as never, to as never), `${from} -> ${to} (${why})`);
  }
  // Identity and illegal moves.
  const never: [string, string][] = [
    ["NEW", "NEW"],
    ["RESPONDED", "RESPONDED"],
    ["RESPONDED", "NEW"],
    ["CLOSED", "RESPONDED"],
    ["SPAM", "RESPONDED"],
    ["SPAM", "IN_REVIEW"],
    ["UNKNOWN", "NEW"],
  ];
  for (const [from, to] of never) {
    assert.ok(!canTransitionEnquiryStatus(from as never, to as never), `${from} -> ${to}`);
  }
});

test("looksLikeSpam requires BOTH a URL and a spam keyword", () => {
  const draft = (message: string): PublicEnquiryDraft => ({
    name: "Ada",
    email: "ada@example.com",
    phone: null,
    subject: null,
    message,
  });
  // Spam keyword with no URL -> not spam.
  assert.equal(looksLikeSpam(draft("Please advise about bitcoin during probate.")), false);
  // URL with no spam keyword -> not spam.
  assert.equal(looksLikeSpam(draft("See https://www.lawfirm.ng for our services.")), false);
  // Genuine legal enquiry merely mentioning a link -> not spam.
  assert.equal(
    looksLikeSpam(draft("I found your site on www.google.com and need a lawyer for my land dispute.")),
    false,
  );
  // URL + spam keyword -> spam. Message must be preserved for recovery.
  assert.equal(
    looksLikeSpam(draft("Claim your bitcoin here https://bit.ly/claim now!")),
    true,
  );
  // bbcode-style link + keyword also catches.
  assert.equal(looksLikeSpam(draft("make money fast [url=http://x.ng]casino[/url]")), true);
  // Keyword appearing inside a longer legit word is not caught.
  assert.equal(looksLikeSpam(draft("https://x.ng cryptocurrency regulation for firms")), false,
    "word-boundary only; 'crypto' in 'cryptocurrency' is not the token");
});

// ---------------------------------------------------------------------------
// RBAC: the analytics hub is permission-derived, not a new grant.
// ---------------------------------------------------------------------------

test("no ANALYTICS permission exists: the hub reuses existing view grants", () => {
  assert.ok(!(PERMISSIONS as readonly string[]).some((permission) => permission.startsWith("ANALYTICS_")));
});

test("every role grant references a declared permission and has no duplicates", () => {
  for (const role of ["SUPER_ADMIN", "ADMIN", "EDITOR"] as const) {
    const grants = rolePermissions(role);
    assert.ok(grants.length > 0, `${role} has grants`);
    assert.equal(new Set(grants).size, grants.length, `${role} grants are unique`);
    for (const grant of grants) {
      assert.ok((PERMISSIONS as readonly string[]).includes(grant), `${role}/${grant} declared`);
    }
  }
});

test("SUPER_ADMIN carries every permission; ADMIN/EDITOR follow their tier", () => {
  assert.deepEqual(rolePermissions(AdminRole.SUPER_ADMIN), PERMISSIONS);
  for (const permission of PERMISSIONS) {
    assert.ok(hasPermission(AdminRole.SUPER_ADMIN, permission));
  }
  // ENQUIRY panel: everyone with ENQUIRY_VIEW; MANAGE grants mutation.
  assert.ok(hasPermission(AdminRole.EDITOR, "ENQUIRY_VIEW"));
  assert.ok(hasPermission(AdminRole.EDITOR, "ENQUIRY_MANAGE"));
  // Subscriber emails are personal data: EDITOR is excluded.
  assert.ok(!hasPermission(AdminRole.EDITOR, "NEWSLETTER_VIEW"));
  assert.ok(hasPermission(AdminRole.ADMIN, "NEWSLETTER_VIEW"));
  // Analytics panels resolve to the same view grants used by nav + pages.
  assert.ok(hasPermission(AdminRole.ADMIN, "CAREER_VIEW"));
  assert.ok(hasPermission(AdminRole.EDITOR, "REPORT_VIEW"));
});

test("canManageRole mirrors the fixed rank ordering", () => {
  assert.ok(canManageRole(AdminRole.SUPER_ADMIN, AdminRole.ADMIN));
  assert.ok(canManageRole(AdminRole.SUPER_ADMIN, AdminRole.EDITOR));
  assert.ok(canManageRole(AdminRole.ADMIN, AdminRole.EDITOR));
  assert.ok(!canManageRole(AdminRole.EDITOR, AdminRole.ADMIN));
  assert.ok(!canManageRole(AdminRole.ADMIN, AdminRole.SUPER_ADMIN));
  assert.ok(!canManageRole(AdminRole.SUPER_ADMIN, AdminRole.SUPER_ADMIN));
});

// The AuditAction union is a type-only list in `@/lib/auth/audit`; the runtime
// viewer filter lives in the server-only `@/lib/admin/audit`. We pin the union
// membership at compile time and the human label at runtime; the DB-backed
// filter is exercised in the smoke test.
const PHASE_20_AUDIT_ACTIONS: readonly AuditAction[] = [
  "ENQUIRY_FOLLOW_UP_SET",
  "ENQUIRY_LAST_CONTACTED_SET",
  "REPORT_LEADS_EXPORTED",
];

test("Phase 20 audit actions are part of the AuditAction union and label cleanly", () => {
  for (const action of PHASE_20_AUDIT_ACTIONS) {
    assert.ok(typeof action === "string");
    assert.ok(auditActionLabel(action).length > 1, `${action} humanises`);
  }
});