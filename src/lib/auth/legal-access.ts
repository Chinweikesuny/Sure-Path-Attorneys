import "server-only";

import { redirect } from "next/navigation";
import { MatterMemberRole, type LegalStaff, type LegalStaffRole, type Prisma } from "@prisma/client";
import type { Permission } from "@/lib/auth/rbac";
import { requireAdmin, assertAdmin, type CurrentAdmin } from "@/lib/auth/session";
import {
  matterMemberRolesAtLeast,
  minimumMatterRoleForPermission,
} from "@/lib/auth/matter-access-policy";
import { db } from "@/lib/db";

/**
 * Legal Operations access is separate from CMS AdminRole. A Legal User must
 * have an active, linked LegalStaff record; SUPER_ADMIN is the emergency
 * firm-wide administrator.
 */
export { LEGAL_ROLE_PERMISSIONS, legalRoleHasPermission } from "@/lib/auth/legal-role-permissions";
import { LEGAL_ROLE_PERMISSIONS } from "@/lib/auth/legal-role-permissions";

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
  const access = await resolveLegalAccess(current);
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
  const access = await resolveLegalAccess(current);
  if (!access || !hasLegalPermission(access, permission)) return null;
  const minimumRole = minimumMatterRoleForPermission(permission, options.minimumMatterRole);
  if (!(await enforceMatterScope(access, options.matterId, minimumRole))) return null;
  return access;
}

export function matterScopeWhere(current: LegalAccessContext): Prisma.MatterWhereInput {
  if (isFirmWideLegalRole(current) || !current.legalStaff) return {};
  return {
    OR: [
      { leadAdminId: current.admin.id },
      { matter_members: { some: { adminUserId: current.admin.id } } },
    ],
  };
}

export function diaryScopeWhere(current: LegalAccessContext): Prisma.calendar_eventsWhereInput {
  if (isFirmWideLegalRole(current) || !current.legalStaff) return {};
  return {
    OR: [
      {
        matter: {
          is: {
            OR: [
              { leadAdminId: current.admin.id },
              { matter_members: { some: { adminUserId: current.admin.id } } },
            ],
          },
        },
      },
      {
        matterId: null,
        OR: [
          { assignedStaffId: current.legalStaff.id },
          { adminUserId: current.admin.id },
        ],
      },
    ],
  };
}

export function taskScopeWhere(current: LegalAccessContext): Prisma.activitiesWhereInput {
  if (isFirmWideLegalRole(current) || !current.legalStaff) return {};
  return {
    kind: "TASK",
    OR: [
      {
        matter: {
          is: {
            OR: [
              { leadAdminId: current.admin.id },
              { matter_members: { some: { adminUserId: current.admin.id } } },
            ],
          },
        },
      },
      { matterId: null, assigneeId: current.admin.id },
    ],
  };
}
