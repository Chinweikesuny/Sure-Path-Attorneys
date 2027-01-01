import type { LegalStaff, LegalStaffRole, AdminRole, Prisma } from "@prisma/client";

export type LegalScopeContext = {
  admin: { id: string; role: AdminRole };
  legalStaff: Pick<LegalStaff, "id"> | null;
  legalRole: LegalStaffRole | "SUPER_ADMIN";
};

export function isFirmWideLegalRole(current: LegalScopeContext): boolean {
  return current.admin.role === "SUPER_ADMIN" ||
    current.admin.role === "ADMIN" ||
    current.admin.role === "MANAGING_PARTNER" ||
    current.admin.role === "PARTNER" ||
    current.legalRole === "SUPER_ADMIN" ||
    current.legalRole === "MANAGING_PARTNER" ||
    current.legalRole === "PARTNER";
}

export function matterScopeWhere(current: LegalScopeContext): Prisma.MatterWhereInput {
  if (isFirmWideLegalRole(current) || !current.legalStaff) return {};
  return {
    OR: [
      { leadAdminId: current.admin.id },
      { matter_members: { some: { adminUserId: current.admin.id } } },
    ],
  };
}

export function diaryScopeWhere(current: LegalScopeContext): Prisma.calendar_eventsWhereInput {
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

export function taskScopeWhere(current: LegalScopeContext): Prisma.activitiesWhereInput {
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
