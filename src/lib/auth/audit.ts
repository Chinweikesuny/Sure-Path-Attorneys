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
  | "TEAM_MEMBER_DELETED";

export type AuditEntityType =
  | "AdminUser"
  | "AdministratorInvitation"
  | "SiteSetting"
  | "TeamMember"
  | "PracticeArea"
  | "Article"
  | "MonthlyReport"
  | "Job"
  | "Media";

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