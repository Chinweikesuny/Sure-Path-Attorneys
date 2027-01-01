import type { ActivityCategory, ActivityChange } from "@/lib/analytics/types";

/**
 * Pure shaping helpers for the audit-backed Live Activity feed.
 *
 * No DB, no `server-only` imports — safe for the client bundle and the unit
 * suite. These mirror the real `AuditAction` vocabulary without inventing
 * actions, and only render before/after diffs that actually exist in audit
 * metadata (the `from`/`to` convention used by the writer in `lib/auth/audit`).
 */

export type AuditMetadataShape = Record<string, unknown> | null | undefined;

// ---- Category mapping -------------------------------------------------------

const CONTENT_ENTITIES = new Set(["Article", "Category", "Tag", "TeamMember", "PracticeArea"]);
const NEWSLETTER_ENTITIES = new Set(["Subscriber"]);
const CAREER_ENTITIES = new Set(["Job", "JobApplication"]);
const LEGAL_ENTITIES = new Set([
  "LegalStaff",
  "Client",
  "Matter",
  "Court",
  "Judge",
  "MatterParty",
  "CalendarEvent",
  "Activity",
  "Document",
]);

export function actionCategory(action: string, entityType: string): ActivityCategory {
  const upper = action.toUpperCase();
  if (
    upper.startsWith("ADMIN_") ||
    upper.startsWith("PASSWORD_") ||
    upper.startsWith("NOTIFICATION_") ||
    upper === "SITE_SETTINGS_UPDATED"
  ) {
    return "administration";
  }
  if (entityType === "MonthlyReport") return "reports";
  if (entityType === "Media") return "media";
  if (entityType === "Enquiry" || entityType === "EnquiryNote") return "enquiries";
  if (CONTENT_ENTITIES.has(entityType)) return "content";
  if (NEWSLETTER_ENTITIES.has(entityType)) return "newsletter";
  if (CAREER_ENTITIES.has(entityType)) return "careers";
  if (LEGAL_ENTITIES.has(entityType)) return "legalOperations";
  return "administration";
}

// ---- Human verb -------------------------------------------------------------

const PREPOSITION_VERBS = new Set([
  "changed the status of",
  "changed the role of",
  "generated a signed url for",
  "added a note to",
  "set a follow-up on",
  "recorded last contact on",
  "accepted an invitation for",
  "revoked the invitation for",
]);

/** Maps an AuditAction code to a natural past-tense verb phrase. */
export function actionVerb(action: string): string {
  const upper = action.toUpperCase();
  const bySuffix: [string, string][] = [
    ["_PUBLISHED", "published"],
    ["_UNPUBLISHED", "unpublished"],
    ["_UPLOADED", "uploaded"],
    ["_SIGNED_URL_GENERATED", "generated a signed URL for"],
    ["_STATUS_CHANGED", "changed the status of"],
    ["_ROLE_CHANGED", "changed the role of"],
    ["_NOTE_ADDED", "added a note to"],
    ["_FOLLOW_UP_SET", "set a follow-up on"],
    ["_LAST_CONTACTED_SET", "recorded last contact on"],
    ["_DOWNLOADED", "downloaded"],
    ["_DELETED", "removed"],
    ["_CREATED", "created"],
    ["_UPDATED", "updated"],
    ["_EXPORTED", "exported"],
    ["_ASSIGNED", "assigned"],
    ["_SIGN_IN", "signed in"],
    ["_SIGN_OUT", "signed out"],
    ["_BOOTSTRAPPED", "completed initial setup"],
    ["_INVITATION_ACCEPTED", "accepted an invitation for"],
    ["_INVITATION_REVOKED", "revoked the invitation for"],
    ["_INVITED", "invited an administrator"],
    ["_REMOVED", "removed an administrator"],
    ["_REACTIVATED", "reactivated"],
    ["_UNSUBSCRIBED", "unsubscribed"],
    ["_RESET_COMPLETED", "completed a password reset for"],
    ["_COMPLETED", "completed"],
  ];
  for (const [suffix, verb] of bySuffix) {
    if (upper.endsWith(suffix)) return verb;
  }
  const fallback = action.toLowerCase().replace(/_/g, " ").trim();
  return fallback.length > 0 ? fallback : "performed an action";
}

/**
 * One dominant verb per action family. A public, unauthenticated event with no
 * actor is described as a visitor; a system event with no actor as the system.
 */
const PUBLIC_VISITOR_ACTIONS = new Set(["REPORT_PDF_DOWNLOADED"]);

export function buildDescription(input: {
  actorName?: string | null;
  action: string;
  entityLabel: string;
  resourceName?: string | null;
}): string {
  const verb = actionVerb(input.action);
  const subject =
    input.actorName?.trim() ||
    (PUBLIC_VISITOR_ACTIONS.has(input.action.toUpperCase()) ? "A visitor" : "The system");
  const entity = input.entityLabel.trim() || "record";
  const prepositional = PREPOSITION_VERBS.has(verb.toLowerCase());
  if (prepositional) {
    return `${subject} ${verb} ${entity}${input.resourceName ? ` ${input.resourceName}` : ""}.`;
  }
  const article = input.resourceName ? "the " : "a ";
  const target = `${article}${entity}${input.resourceName ? ` ${input.resourceName}` : ""}`;
  return `${subject} ${verb} ${target}.`;
}

// ---- Before / after diffs ---------------------------------------------------

function printable(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  try {
    const serialised = JSON.stringify(value);
    return serialised === undefined ? String(value) : serialised;
  } catch {
    return String(value);
  }
}

/** "DRAFT" -> "Draft", "SUPER_ADMIN" -> "Super Admin". */
export function prettyValue(value: string): string {
  if (!value) return value;
  return value
    .replace(/_/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

/**
 * The audit writer stores before/after as metadata `{ from, to }`. That is the
 * only real diff source — this function never fabricates transitions the trail
 * did not record.
 */
export function deriveChanges(
  action: string,
  metadata: AuditMetadataShape,
): ActivityChange[] {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return [];
  const raw = metadata as Record<string, unknown>;
  if (!("from" in raw) && !("to" in raw)) return [];
  const label = action.toUpperCase().endsWith("_ROLE_CHANGED")
    ? "Role"
    : action.toUpperCase().endsWith("_VISIBILITY_CHANGED")
      ? "Visibility"
      : "Status";
  return [
    {
      field: label.toLowerCase(),
      label,
      previousValue: prettyValue(printable(raw.from)),
      newValue: prettyValue(printable(raw.to)),
    },
  ];
}

// ---- Redaction --------------------------------------------------------------

/** Defensive denylist — the audit writer already avoids these by discipline. */
export const SENSITIVE_METADATA_KEYS = [
  "password",
  "token",
  "secret",
  "credential",
  "authorization",
  "authheader",
  "apikey",
  "accesskey",
  "secretkey",
  "privatekey",
  "session",
  "cookie",
  "unsubscribetoken",
  "objectkey",
];

/** Drops sensitive keys from metadata before anything reaches the client. */
export function redactMetadata(metadata: AuditMetadataShape): Record<string, unknown> {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return {};
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(metadata)) {
    const lowered = key.toLowerCase();
    if (SENSITIVE_METADATA_KEYS.some((sensitive) => lowered.includes(sensitive))) continue;
    out[key] = value;
  }
  return out;
}

export function flattenMetadata(
  metadata: AuditMetadataShape,
): { key: string; value: string }[] {
  return Object.entries(redactMetadata(metadata)).map(([key, value]) => ({
    key,
    value: printable(value),
  }));
}