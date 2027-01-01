import { test } from "node:test";
import assert from "node:assert/strict";
import { AdminRole, MatterMemberRole } from "@prisma/client";
import { hasPermission, rolePermissions } from "@/lib/auth/rbac";
import { legalRoleHasPermission, LEGAL_ROLE_PERMISSIONS } from "@/lib/auth/legal-role-permissions";
import {
  matterMemberRolesAtLeast,
  minimumMatterRoleForPermission,
} from "@/lib/auth/matter-access-policy";
import {
  diaryScopeWhere,
  isFirmWideLegalRole,
  matterScopeWhere,
  taskScopeWhere,
} from "@/lib/auth/legal-scope";
import { navGroupsForRole } from "@/lib/admin-nav";

test("matter membership level gates matter-scoped reads and writes", () => {
  assert.equal(minimumMatterRoleForPermission("MATTER_VIEW"), MatterMemberRole.READ);
  assert.equal(minimumMatterRoleForPermission("TASK_MANAGE"), MatterMemberRole.WRITE);
  assert.deepEqual(matterMemberRolesAtLeast(MatterMemberRole.READ), [
    MatterMemberRole.READ,
    MatterMemberRole.WRITE,
    MatterMemberRole.MANAGE,
  ]);
  assert.deepEqual(matterMemberRolesAtLeast(MatterMemberRole.WRITE), [
    MatterMemberRole.WRITE,
    MatterMemberRole.MANAGE,
  ]);
  assert.deepEqual(matterMemberRolesAtLeast(MatterMemberRole.MANAGE), [
    MatterMemberRole.MANAGE,
  ]);
});

test("matter membership management requires an explicit MANAGE level", () => {
  assert.equal(
    minimumMatterRoleForPermission("MATTER_MANAGE", MatterMemberRole.MANAGE),
    MatterMemberRole.MANAGE,
  );
});

test("legal query scopes stay matter-limited for associates and firm-wide for partners", () => {
  const associate = {
    admin: { id: "associate-1", role: AdminRole.LEGAL_USER },
    legalStaff: { id: "staff-1" },
    legalRole: "ASSOCIATE" as const,
  };
  assert.equal(isFirmWideLegalRole(associate), false);
  assert.deepEqual(matterScopeWhere(associate), {
    OR: [
      { leadAdminId: "associate-1" },
      { matter_members: { some: { adminUserId: "associate-1" } } },
    ],
  });
  assert.deepEqual(taskScopeWhere(associate), {
    kind: "TASK",
    OR: [
      {
        matter: {
          is: {
            OR: [
              { leadAdminId: "associate-1" },
              { matter_members: { some: { adminUserId: "associate-1" } } },
            ],
          },
        },
      },
      { matterId: null, assigneeId: "associate-1" },
    ],
  });
  assert.deepEqual(diaryScopeWhere(associate), {
    OR: [
      {
        matter: {
          is: {
            OR: [
              { leadAdminId: "associate-1" },
              { matter_members: { some: { adminUserId: "associate-1" } } },
            ],
          },
        },
      },
      {
        matterId: null,
        OR: [
          { assignedStaffId: "staff-1" },
          { adminUserId: "associate-1" },
        ],
      },
    ],
  });

  const partner = { ...associate, legalRole: "PARTNER" as const };
  assert.equal(isFirmWideLegalRole(partner), true);
  assert.deepEqual(matterScopeWhere(partner), {});
});

test("Legal User accounts have no CMS permissions", () => {
  assert.deepEqual(rolePermissions(AdminRole.LEGAL_USER), []);
  assert.equal(hasPermission(AdminRole.LEGAL_USER, "TEAM_VIEW"), false);
  assert.equal(hasPermission(AdminRole.LEGAL_USER, "ADMIN_VIEW"), false);
});

test("partners receive firm-wide legal operations permissions", () => {
  for (const role of ["MANAGING_PARTNER", "PARTNER"] as const) {
    assert.equal(legalRoleHasPermission(role, "MATTER_VIEW"), true);
    assert.equal(legalRoleHasPermission(role, "MATTER_MANAGE"), true);
    assert.equal(legalRoleHasPermission(role, "CLIENT_VIEW"), true);
    assert.equal(legalRoleHasPermission(role, "LEGAL_STAFF_MANAGE"), true);
    assert.equal(legalRoleHasPermission(role, "DOCUMENT_MANAGE"), true);
  }
});

test("senior associates can manage assigned matters but cannot administer staff or client records", () => {
  assert.equal(legalRoleHasPermission("SENIOR_ASSOCIATE", "MATTER_VIEW"), true);
  assert.equal(legalRoleHasPermission("SENIOR_ASSOCIATE", "MATTER_MANAGE"), false);
  assert.equal(legalRoleHasPermission("SENIOR_ASSOCIATE", "TASK_MANAGE"), true);
  assert.equal(legalRoleHasPermission("SENIOR_ASSOCIATE", "DOCUMENT_MANAGE"), true);
  assert.equal(legalRoleHasPermission("SENIOR_ASSOCIATE", "CLIENT_VIEW"), false);
  assert.equal(legalRoleHasPermission("SENIOR_ASSOCIATE", "LEGAL_STAFF_MANAGE"), false);
});

test("associates and trainees have progressively restricted matter permissions", () => {
  assert.equal(legalRoleHasPermission("ASSOCIATE", "MATTER_VIEW"), true);
  assert.equal(legalRoleHasPermission("ASSOCIATE", "ACTIVITY_MANAGE"), true);
  assert.equal(legalRoleHasPermission("ASSOCIATE", "DOCUMENT_VIEW"), true);
  assert.equal(legalRoleHasPermission("ASSOCIATE", "DOCUMENT_MANAGE"), false);
  assert.equal(legalRoleHasPermission("TRAINEE", "MATTER_VIEW"), true);
  assert.equal(legalRoleHasPermission("TRAINEE", "ACTIVITY_MANAGE"), false);
  assert.equal(legalRoleHasPermission("TRAINEE", "DOCUMENT_VIEW"), true);
  assert.equal(legalRoleHasPermission("TRAINEE", "DOCUMENT_MANAGE"), false);
});

test("support roles receive only their operational permissions", () => {
  assert.equal(legalRoleHasPermission("PARALEGAL", "DOCUMENT_MANAGE"), true);
  assert.equal(legalRoleHasPermission("PARALEGAL", "MATTER_MANAGE"), false);
  assert.equal(legalRoleHasPermission("LEGAL_SECRETARY", "DIARY_MANAGE"), true);
  assert.equal(legalRoleHasPermission("LEGAL_SECRETARY", "DOCUMENT_MANAGE"), false);
  assert.deepEqual(LEGAL_ROLE_PERMISSIONS.FINANCE, []);
  assert.deepEqual(LEGAL_ROLE_PERMISSIONS.OTHER, []);
});

test("legal analytics appears once in navigation for firm-wide legal administrators", () => {
  const analyticsItems = navGroupsForRole(AdminRole.SUPER_ADMIN, "SUPER_ADMIN")
    .flatMap((group) => group.items)
    .filter((item) => item.href === "/admin/analytics");

  assert.equal(analyticsItems.length, 1);
  assert.equal(analyticsItems[0].label, "Legal Analytics");
});
