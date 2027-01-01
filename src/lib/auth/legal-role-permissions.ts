import type { AdminRole, LegalStaffRole } from "@prisma/client";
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
  return LEGAL_ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

export const ADMIN_ROLE_TO_LEGAL_ROLE: Partial<Record<AdminRole, LegalStaffRole>> = {
  MANAGING_PARTNER: "MANAGING_PARTNER",
  PARTNER: "PARTNER",
  SENIOR_ASSOCIATE: "SENIOR_ASSOCIATE",
  ASSOCIATE: "ASSOCIATE",
  TRAINEE_ASSOCIATE: "TRAINEE",
  ADMINISTRATIVE_STAFF: "ADMINISTRATIVE",
};

const STAFF_ROLE_SENIORITY: Record<LegalStaffRole, number> = {
  MANAGING_PARTNER: 10,
  PARTNER: 9,
  SENIOR_ASSOCIATE: 8,
  ASSOCIATE: 7,
  JUNIOR_ASSOCIATE: 6,
  PARALEGAL: 5,
  LEGAL_SECRETARY: 5,
  TRAINEE: 4,
  FINANCE: 3,
  ADMINISTRATIVE: 3,
  OTHER: 0,
};

export function resolveAdminLegalStaffRole(
  adminRole: AdminRole,
  staffRole: LegalStaffRole | null | undefined,
): LegalStaffRole | null {
  const mapped = ADMIN_ROLE_TO_LEGAL_ROLE[adminRole];
  if (mapped && staffRole) {
    return STAFF_ROLE_SENIORITY[mapped] >= STAFF_ROLE_SENIORITY[staffRole] ? mapped : staffRole;
  }
  return mapped ?? staffRole ?? null;
}
