import { test } from "node:test";
import assert from "node:assert/strict";
import { legalRoleHasPermission } from "@/lib/auth/legal-role-permissions";

test("partners receive firm-wide legal operations permissions", () => {
  for (const role of ["MANAGING_PARTNER", "PARTNER"] as const) {
    assert.equal(legalRoleHasPermission(role, "CLIENT_VIEW"), true);
    assert.equal(legalRoleHasPermission(role, "MATTER_MANAGE"), true);
    assert.equal(legalRoleHasPermission(role, "LEGAL_STAFF_MANAGE"), true);
    assert.equal(legalRoleHasPermission(role, "DOCUMENT_MANAGE"), true);
  }
});

test("senior associates can work on assigned matters without firm administration", () => {
  assert.equal(legalRoleHasPermission("SENIOR_ASSOCIATE", "MATTER_VIEW"), true);
  assert.equal(legalRoleHasPermission("SENIOR_ASSOCIATE", "TASK_MANAGE"), true);
  assert.equal(legalRoleHasPermission("SENIOR_ASSOCIATE", "DOCUMENT_MANAGE"), true);
  assert.equal(legalRoleHasPermission("SENIOR_ASSOCIATE", "CLIENT_VIEW"), false);
  assert.equal(legalRoleHasPermission("SENIOR_ASSOCIATE", "MATTER_MANAGE"), false);
  assert.equal(legalRoleHasPermission("SENIOR_ASSOCIATE", "LEGAL_STAFF_MANAGE"), false);
});

test("associates can read documents but cannot upload or administer matters", () => {
  assert.equal(legalRoleHasPermission("ASSOCIATE", "MATTER_VIEW"), true);
  assert.equal(legalRoleHasPermission("ASSOCIATE", "DOCUMENT_VIEW"), true);
  assert.equal(legalRoleHasPermission("ASSOCIATE", "DOCUMENT_MANAGE"), false);
  assert.equal(legalRoleHasPermission("ASSOCIATE", "MATTER_MANAGE"), false);
});

test("junior associates and trainees have read-only matter access", () => {
  for (const role of ["JUNIOR_ASSOCIATE", "TRAINEE"] as const) {
    assert.equal(legalRoleHasPermission(role, "MATTER_VIEW"), true);
    assert.equal(legalRoleHasPermission(role, "DOCUMENT_VIEW"), true);
    assert.equal(legalRoleHasPermission(role, "TASK_MANAGE"), false);
    assert.equal(legalRoleHasPermission(role, "ACTIVITY_MANAGE"), false);
    assert.equal(legalRoleHasPermission(role, "DOCUMENT_MANAGE"), false);
  }
});

test("paralegals and legal secretaries receive operational rather than firm-wide access", () => {
  assert.equal(legalRoleHasPermission("PARALEGAL", "DIARY_MANAGE"), true);
  assert.equal(legalRoleHasPermission("PARALEGAL", "DOCUMENT_MANAGE"), true);
  assert.equal(legalRoleHasPermission("PARALEGAL", "CLIENT_VIEW"), false);
  assert.equal(legalRoleHasPermission("LEGAL_SECRETARY", "TASK_MANAGE"), true);
  assert.equal(legalRoleHasPermission("LEGAL_SECRETARY", "DOCUMENT_MANAGE"), false);
});

test("administrative, finance and other roles receive no matter-file permissions by default", () => {
  for (const role of ["ADMINISTRATIVE", "FINANCE", "OTHER"] as const) {
    assert.equal(legalRoleHasPermission(role, "MATTER_VIEW"), false);
    assert.equal(legalRoleHasPermission(role, "DOCUMENT_VIEW"), false);
    assert.equal(legalRoleHasPermission(role, "CLIENT_VIEW"), false);
  }
  assert.equal(legalRoleHasPermission("ADMINISTRATIVE", "COURT_VIEW"), true);
});
