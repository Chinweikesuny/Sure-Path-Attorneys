import "server-only";

import { redirect } from "next/navigation";
import type { LegalStaff, LegalStaffRole, Prisma } from "@prisma/client";
import type { Permission } from "@/lib/auth/rbac";
import { requireAdmin, assertAdmin, type CurrentAdmin } from "@/lib/auth/session";
import { db } from "@/lib/db";

/**
 * Legal Operations access is deliberately separate from CMS AdminRole.
 * An active CMS ADMIN must also have an active, linked LegalStaff record.
 * SUPER_ADMIN remains the emergency firm-wide administrator.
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

export type LegalAccessContext = CurrentAdmin & {
  legalStaff: LegalStaff | null;
  legalRole: LegalStaffRole | "SUPER_ADMIN";
  permissions: readonly Permission[];
};

const SUPER_ADMIN_PERMISSIONS: readonly Permission[] = [
  "LEGAL_STAFF_VIEW", "LEGAL_STAFF_MANAGE", "CLIENT_VIEW", "CLIENT_MANAGE",
  "MATTER_VIEW", "MATTER_MANAGE", "COURT_VIEW", "COURT_MANAGE",
  "DIARY_VIEW", "DIARY_MANAGE", "TASK_VIEW", "TASK_MANAGE",
  "ACTIVITY_VIEW", "ACTIVITY_MANAGE", "DOCUMENT_VIEW", "DOCUMENT_MANAGE",
];

export function legalRoleHasPermission(role: LegalStaffRole, permission: Permission): boolean {
  return LEGAL_ROLE_PERMISSIONS[role].includes(permission);
}

export function hasLegalPermission(current: LegalAccessContext, permission: Permission): boolean {
  return current.permissions.includes(permission);
}

export function isFirmWideLegalRole(current: LegalAccessContext): boolean {
  return current.legalRole === "SUPER_ADMIN" ||
    current.legalRole === "MANAGING_PARTNER" ||
    current.legalRole === "PARTNER";
}

async function resolveLegalAccess(current: CurrentAdmin): Promise<LegalAccessContext | null> {
  if (current.admin.role === "SUPER_ADMIN") {
    return { ...current, legalStaff: null, legalRole: "SUPER_ADMIN", permissions: SUPER_ADMIN_PERMISSIONS };
  }
  // LEGAL_USER has no CMS grants. ADMIN remains supported for existing firm administrators.
  if (current.admin.role !== "ADMIN" && current.admin.role !== "LEGAL_USER") return null;

  const legalStaff = await db.legalStaff.findUnique({ where: { adminUserId: current.admin.id } });
  if (!legalStaff || legalStaff.status !== "ACTIVE") return null;

  return {
    ...current,
    legalStaff,
    legalRole: legalStaff.role,
    permissions: LEGAL_ROLE_PERMISSIONS[legalStaff.role],
  };
}

async function hasMatterAssignment(staffId: string, matterId: string): Promise<boolean> {
  const assignment = await db.matterAssignment.findUnique({
    where: { matterId_staffId: { matterId, staffId } },
    select: { id: true },
  });
  return Boolean(assignment);
}

async function enforceMatterScope(
  current: LegalAccessContext,
  matterId?: string,
): Promise<boolean> {
  if (!matterId || isFirmWideLegalRole(current)) return true;
  if (!current.legalStaff) return current.legalRole === "SUPER_ADMIN";
  return hasMatterAssignment(current.legalStaff.id, matterId);
}

export async function requireLegalPermission(
  permission: Permission,
  options: { matterId?: string } = {},
): Promise<LegalAccessContext> {
  const current = await requireAdmin();
  const access = await resolveLegalAccess(current);
  if (!access || !hasLegalPermission(access, permission)) redirect("/admin/unauthorized");
  if (!(await enforceMatterScope(access, options.matterId))) redirect("/admin/unauthorized");
  return access;
}

export async function assertLegalPermission(
  permission: Permission,
  options: { matterId?: string } = {},
): Promise<LegalAccessContext | null> {
  const current = await assertAdmin();
  if (!current) return null;
  const access = await resolveLegalAccess(current);
  if (!access || !hasLegalPermission(access, permission)) return null;
  if (!(await enforceMatterScope(access, options.matterId))) return null;
  return access;
}

export function matterScopeWhere(current: LegalAccessContext): Prisma.MatterWhereInput {
  if (isFirmWideLegalRole(current) || !current.legalStaff) return {};
  return { assignments: { some: { staffId: current.legalStaff.id } } };
}

export function diaryScopeWhere(current: LegalAccessContext): Prisma.DiaryEventWhereInput {
  if (isFirmWideLegalRole(current) || !current.legalStaff) return {};
  return {
    OR: [
      { matter: { assignments: { some: { staffId: current.legalStaff.id } } } },
      { matterId: null, assignedStaffId: current.legalStaff.id },
    ],
  };
}

export function taskScopeWhere(current: LegalAccessContext): Prisma.MatterTaskWhereInput {
  if (isFirmWideLegalRole(current) || !current.legalStaff) return {};
  return {
    OR: [
      { matter: { assignments: { some: { staffId: current.legalStaff.id } } } },
      { matterId: null, assignedStaffId: current.legalStaff.id },
    ],
  };
}
