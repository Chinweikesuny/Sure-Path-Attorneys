import type { LegalStaffRole } from "@prisma/client";
import type { Permission } from "@/lib/auth/rbac";

/**
 * Legal permissions are independent of CMS AdminRole. These grants are
 * intentionally least-privilege; matter-level assignment is enforced by
 * legal-access.ts in addition to this role matrix.
 */
export const LEGAL_ROLE_PERMISSIONS: Record<LegalStaffRole, readonly Permission[]> = {
  MANAGING_PARTNER: [
    "LEGAL_STAFF_VIEW", "LEGAL_STAFF_MANAGE", "CLIENT_VIEW", "CLIENT_MANAGE",
    "MATTER_VIEW", "MATTER_MANAGE", "COURT_VIEW", "COURT_MANAGE",
    "DIARY_VIEW", "DIARY_MANAGE", "TASK_VIEW", "TASK_MANAGE",
    "ACTIVITY_VIEW", "ACTIVITY_MANAGE", "DOCUMENT_VIEW", "DOCUMENT_MANAGE",
  ],
  PARTNER: [
    "LEGAL_STAFF_VIEW", "LEGAL_STAFF_MANAGE", "CLIENT_VIEW", "CLIENT_MANAGE",
    "MATTER_VIEW", "MATTER_MANAGE", "COURT_VIEW", "COURT_MANAGE",
    "DIARY_VIEW", "DIARY_MANAGE", "TASK_VIEW", "TASK_MANAGE",
    "ACTIVITY_VIEW", "ACTIVITY_MANAGE", "DOCUMENT_VIEW", "DOCUMENT_MANAGE",
  ],
  SENIOR_ASSOCIATE: [
    "MATTER_VIEW", "COURT_VIEW", "DIARY_VIEW", "DIARY_MANAGE",
    "TASK_VIEW", "TASK_MANAGE", "ACTIVITY_VIEW", "ACTIVITY_MANAGE",
    "DOCUMENT_VIEW", "DOCUMENT_MANAGE",
  ],
  ASSOCIATE: [
    "MATTER_VIEW", "COURT_VIEW", "DIARY_VIEW", "DIARY_MANAGE",
    "TASK_VIEW", "TASK_MANAGE", "ACTIVITY_VIEW", "ACTIVITY_MANAGE",
    "DOCUMENT_VIEW",
  ],
  JUNIOR_ASSOCIATE: [
    "MATTER_VIEW", "COURT_VIEW", "DIARY_VIEW", "TASK_VIEW",
    "ACTIVITY_VIEW", "DOCUMENT_VIEW",
  ],
  TRAINEE: [
    "MATTER_VIEW", "COURT_VIEW", "DIARY_VIEW", "TASK_VIEW",
    "ACTIVITY_VIEW", "DOCUMENT_VIEW",
  ],
  PARALEGAL: [
    "MATTER_VIEW", "COURT_VIEW", "DIARY_VIEW", "DIARY_MANAGE",
    "TASK_VIEW", "TASK_MANAGE", "ACTIVITY_VIEW", "DOCUMENT_VIEW", "DOCUMENT_MANAGE",
  ],
  LEGAL_SECRETARY: [
    "MATTER_VIEW", "COURT_VIEW", "DIARY_VIEW", "DIARY_MANAGE",
    "TASK_VIEW", "TASK_MANAGE", "DOCUMENT_VIEW",
  ],
  ADMINISTRATIVE: ["COURT_VIEW"],
  FINANCE: [],
  OTHER: [],
};

export function legalRoleHasPermission(role: LegalStaffRole, permission: Permission): boolean {
  return LEGAL_ROLE_PERMISSIONS[role].includes(permission);
}
