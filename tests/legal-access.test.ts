import { test } from "node:test";
import assert from "node:assert/strict";
import { AdminRole } from "@prisma/client";
import { hasPermission, rolePermissions } from "@/lib/auth/rbac";
import { legalRoleHasPermission, LEGAL_ROLE_PERMISSIONS } from "@/lib/auth/legal-role-permissions";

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
