import { db } from "@/lib/db";
import type { Prisma } from "@prisma/client";

/**
 * Audit-log foundation.
 *
 * Append-only record of administrative actions. The Phase-5 audit UI will read
 * these rows; there is deliberately no UI here. Credentials, OAuth secrets,
 * tokens and plaintext invitation tokens must never be passed to `logAudit`.
 */

export type AuditAction =
  | "ADMIN_BOOTSTRAPPED"
  | "ADMIN_SIGN_IN"
  | "ADMIN_SIGN_OUT"
  | "ADMIN_INVITED"
  | "ADMIN_INVITATION_ACCEPTED"
  | "ADMIN_INVITATION_REVOKED"
  | "ADMIN_STATUS_CHANGED"
  | "ADMIN_ROLE_CHANGED"
  | "ADMIN_REMOVED"
  | "SITE_SETTINGS_UPDATED"
  // Team (Phase 5B — Our People CMS)
  | "TEAM_MEMBER_CREATED"
  | "TEAM_MEMBER_UPDATED"
  | "TEAM_MEMBER_PUBLISHED"
  | "TEAM_MEMBER_UNPUBLISHED"
  | "TEAM_MEMBER_ARCHIVED"
  | "TEAM_MEMBER_DELETED"
  // Insights (Phase 5C — Article CMS)
  | "ARTICLE_CREATED"
  | "ARTICLE_UPDATED"
  | "ARTICLE_PUBLISHED"
  | "ARTICLE_UNPUBLISHED"
  | "ARTICLE_ARCHIVED"
  | "ARTICLE_DELETED"
  // Taxonomy (Phase 14 — Category / Tag management)
  | "CATEGORY_CREATED"
  | "CATEGORY_UPDATED"
  | "CATEGORY_DELETED"
  | "TAG_CREATED"
  | "TAG_UPDATED"
  | "TAG_DELETED"
  // Practice Areas (Phase 9 — Practice Areas CMS)
  | "PRACTICE_AREA_CREATED"
  | "PRACTICE_AREA_UPDATED"
  | "PRACTICE_AREA_PUBLISHED"
  | "PRACTICE_AREA_UNPUBLISHED"
  | "PRACTICE_AREA_ARCHIVED"
  | "PRACTICE_AREA_DELETED"
  // Reports (Phase 5D — Monthly Reports CMS)
  | "REPORT_CREATED"
  | "REPORT_UPDATED"
  | "REPORT_PUBLISHED"
  | "REPORT_UNPUBLISHED"
  | "REPORT_ARCHIVED"
  | "REPORT_DELETED"
  // Reports (Phase 8 — premium gated downloads)
  | "REPORT_PDF_DOWNLOADED"
  // Careers (Phase 5E — Careers CMS)
  | "JOB_CREATED"
  | "JOB_UPDATED"
  | "JOB_PUBLISHED"
  | "JOB_CLOSED"
  | "JOB_ARCHIVED"
  | "JOB_DELETED"
  | "APPLICATION_STATUS_CHANGED"
  // Media (Phase 6 — Object Storage & Media CMS)
  | "MEDIA_UPLOADED"
  | "MEDIA_UPDATED"
  | "MEDIA_VISIBILITY_CHANGED"
  | "MEDIA_SIGNED_URL_GENERATED"
  | "MEDIA_DELETED"
  // Enquiries (Phase 7 — Contact / Enquiries CMS)
  | "ENQUIRY_STATUS_CHANGED"
  | "ENQUIRY_ASSIGNED"
  | "ENQUIRY_NOTE_ADDED"
  | "ENQUIRY_DELETED"
  // Enquiries (Phase 20 — operational scheduling + report-lead export)
  | "ENQUIRY_FOLLOW_UP_SET"
  | "ENQUIRY_LAST_CONTACTED_SET"
  // Newsletter (Phase 15 — subscribers). Public subscribe/confirm/unsubscribe
  // flows deliberately write NO admin audit events; these cover only
  // administrator actions on the subscribers table.
  | "SUBSCRIBER_UNSUBSCRIBED"
  | "SUBSCRIBER_REACTIVATED"
  | "SUBSCRIBER_DELETED"
  | "NEWSLETTER_EXPORTED"
  // Campaigns (Phase 23 — newsletter broadcast). Metadata must stay aggregate:
  // never emails, unsubscribe tokens or the body markdown.
  | "CAMPAIGN_CREATED"
  | "CAMPAIGN_UPDATED"
  | "CAMPAIGN_SENT"
  // Campaigns (Phase 24 — authoring confidence + operational recovery).
  | "CAMPAIGN_TEST_SENT"
  | "CAMPAIGN_DUPLICATED"
  | "CAMPAIGN_FORCE_FAILED"
  // Reports (Phase 20 — administrator export of report download leads)
  | "REPORT_LEADS_EXPORTED"
  // Administrator passwords (Phase 16 — self-service + reset). There is no
  // PASSWORD_RESET_REQUESTED: requesting a reset is deliberately unaudited to
  // avoid leaking account existence into the audit trail.
  | "PASSWORD_SET"
  | "PASSWORD_CHANGED"
  | "PASSWORD_RESET_COMPLETED"
  // Admin notifications (Phase 19 — attention layer). Only administrator-driven
  // state changes are audited; automatic notification creation is not.
  | "NOTIFICATION_READ"
  | "NOTIFICATION_DISMISSED";

export type AuditEntityType =
  | "AdminUser"
  | "AdministratorInvitation"
  | "SiteSetting"
  | "TeamMember"
  | "PracticeArea"
  | "Article"
  | "Category"
  | "Tag"
  | "MonthlyReport"
  | "Job"
  | "JobApplication"
  | "Media"
  | "Enquiry"
  | "EnquiryNote"
  | "Subscriber"
  | "AdminNotification"
  | "Campaign";

export type LogAuditInput = {
  actorId?: string | null;
  action: AuditAction;
  entityType: AuditEntityType;
  entityId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  /** Non-sensitive structured context. Never credentials or tokens. */
  metadata?: Prisma.InputJsonValue;
};

/**
 * Derives best-effort client address/user-agent from a Request's headers.
 */
export function describeRequest(headers: Headers): {
  ipAddress: string | null;
  userAgent: string | null;
} {
  const forwarded = headers.get("x-forwarded-for");
  const ipAddress =
    forwarded?.split(",")[0]?.trim() || headers.get("x-real-ip") || null;
  return {
    ipAddress,
    userAgent: headers.get("user-agent"),
  };
}

export async function logAudit(input: LogAuditInput): Promise<void> {
  try {
    await db.auditLog.create({
      data: {
        actorId: input.actorId ?? null,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId ?? null,
        ipAddress: input.ipAddress ?? null,
        userAgent: input.userAgent ?? null,
        metadata: input.metadata ? input.metadata : undefined,
      },
    });
  } catch (error) {
    // Auditing must never break the primary operation (login, invite, etc.).
    console.error("[audit] failed to write audit event", error);
  }
}