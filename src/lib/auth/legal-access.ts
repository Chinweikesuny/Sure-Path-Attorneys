import "server-only";

import { redirect } from "next/navigation";
import { MatterMemberRole, type LegalStaff, type LegalStaffRole } from "@prisma/client";
import type { Permission } from "@/lib/auth/rbac";
import { requireAdmin, assertAdmin, type CurrentAdmin } from "@/lib/auth/session";
import {
  matterMemberRolesAtLeast,
  minimumMatterRoleForPermission,
} from "@/lib/auth/matter-access-policy";
import { isFirmWideLegalRole } from "@/lib/auth/legal-scope";
import { db } from "@/lib/db";
export {
  diaryScopeWhere,
  isFirmWideLegalRole,
  matterScopeWhere,
  taskScopeWhere,
} from "@/lib/auth/legal-scope";

/**
 * Legal Operations access is separate from CMS AdminRole. A Legal User must
 * have an active, linked LegalStaff record; SUPER_ADMIN is the emergency
 * firm-wide administrator.
 */
export { LEGAL_ROLE_PERMISSIONS, legalRoleHasPermission } from "@/lib/auth/legal-role-permissions";
import { LEGAL_ROLE_PERMISSIONS, resolveAdminLegalStaffRole } from "@/lib/auth/legal-role-permissions";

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


export function hasLegalPermission(current: LegalAccessContext, permission: Permission): boolean {
  return current.permissions.includes(permission);
}

export async function getLegalAccess(current: CurrentAdmin): Promise<LegalAccessContext | null> {
  const adminRole = current.admin.role;
  if (adminRole === "SUPER_ADMIN" || adminRole === "ADMIN") {
    const profile = await db.legalStaff.findUnique({ where: { adminUserId: current.admin.id } });
    return {
      ...current,
      legalStaff: profile?.status === "ACTIVE" ? profile : null,
      legalRole: "SUPER_ADMIN",
      permissions: SUPER_ADMIN_PERMISSIONS,
    };
  }

  if (adminRole === "LEGAL_USER") {
    const legalStaff = await db.legalStaff.findUnique({ where: { adminUserId: current.admin.id } });
    if (!legalStaff || legalStaff.status !== "ACTIVE") return null;
    return {
      ...current,
      legalStaff,
      legalRole: legalStaff.role,
      permissions: LEGAL_ROLE_PERMISSIONS[legalStaff.role],
    };
  }

  const profile = await db.legalStaff.findUnique({ where: { adminUserId: current.admin.id } });
  const activeStaff = profile?.status === "ACTIVE" ? profile : null;
  const effectiveRole = resolveAdminLegalStaffRole(adminRole, activeStaff?.role ?? null);
  if (!effectiveRole) return null;

  return {
    ...current,
    legalStaff: activeStaff,
    legalRole: effectiveRole,
    permissions: LEGAL_ROLE_PERMISSIONS[effectiveRole],
  };
}

async function hasMatterAccess(
  adminUserId: string,
  matterId: string,
  minimumRole: MatterMemberRole,
): Promise<boolean> {
  const allowedRoles = matterMemberRolesAtLeast(minimumRole);
  const matter = await db.matter.findFirst({
    where: {
      id: matterId,
      OR: [
        { leadAdminId: adminUserId },
        { matter_members: { some: { adminUserId, role: { in: allowedRoles } } } },
      ],
    },
    select: { id: true },
  });
  return Boolean(matter);
}

async function enforceMatterScope(
  current: LegalAccessContext,
  matterId?: string,
  minimumRole: MatterMemberRole = MatterMemberRole.READ,
): Promise<boolean> {
  if (!matterId || isFirmWideLegalRole(current)) return true;
  if (!current.legalStaff) return current.legalRole === "SUPER_ADMIN";
  return hasMatterAccess(current.admin.id, matterId, minimumRole);
}

export async function requireLegalPermission(
  permission: Permission,
  options: { matterId?: string; minimumMatterRole?: MatterMemberRole } = {},
): Promise<LegalAccessContext> {
  const current = await requireAdmin();
  const access = await getLegalAccess(current);
  if (!access || !hasLegalPermission(access, permission)) redirect("/admin/unauthorized");
  const minimumRole = minimumMatterRoleForPermission(permission, options.minimumMatterRole);
  if (!(await enforceMatterScope(access, options.matterId, minimumRole))) redirect("/admin/unauthorized");
  return access;
}

export async function assertLegalPermission(
  permission: Permission,
  options: { matterId?: string; minimumMatterRole?: MatterMemberRole } = {},
): Promise<LegalAccessContext | null> {
  const current = await assertAdmin();
  if (!current) return null;
  const access = await getLegalAccess(current);
  if (!access || !hasLegalPermission(access, permission)) return null;
  const minimumRole = minimumMatterRoleForPermission(permission, options.minimumMatterRole);
  if (!(await enforceMatterScope(access, options.matterId, minimumRole))) return null;
  return access;
}

export async function canAccessMatterInScope(
  current: LegalAccessContext,
  permission: Permission,
  matterId?: string | null,
  minimumRole?: MatterMemberRole,
): Promise<boolean> {
  if (!hasLegalPermission(current, permission)) return false;
  const requiredRole = minimumMatterRoleForPermission(permission, minimumRole);
  return enforceMatterScope(current, matterId ?? undefined, requiredRole);
}
