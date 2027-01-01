import { test } from "node:test";
import assert from "node:assert/strict";
import type { AdminRole, LegalStaffRole } from "@prisma/client";
import {
  canDeleteClientRecord,
  canDeleteCourtOrJudgeRecord,
  canDeleteDiaryEventRecord,
  canDeleteDocumentRecord,
  canDeleteMatterRecord,
  canDeleteStaffRecord,
  canDeleteTaskRecord,
  canEditClientRecord,
  canEditCourtOrJudgeRecord,
  canEditDiaryEventRecord,
  canEditMatterRecord,
  canEditStaffRecord,
  canEditTaskRecord,
  canSetMatterDiaryListing,
  hasFullLegalRecordAuthority,
  isManagingPartner,
  isMatterCreator,
  isSystemAdministrator,
  toLegalActor,
  type LegalActor,
} from "@/lib/auth/legal-record-policy";
import { resolveAdminLegalStaffRole } from "@/lib/auth/legal-role-permissions";

function actor(adminRole: AdminRole, legalRole: LegalStaffRole | "SUPER_ADMIN", adminId = "user-1"): LegalActor {
  return { adminId, adminRole, legalRole };
}

const MP = actor("LEGAL_USER", "MANAGING_PARTNER", "mp-1");
const MP_DIRECT = actor("MANAGING_PARTNER", "MANAGING_PARTNER", "mp-2");
const ADMIN = actor("ADMIN", "SUPER_ADMIN", "admin-1");
const SUPER_ADMIN = actor("SUPER_ADMIN", "SUPER_ADMIN", "sa-1");
const PARTNER = actor("PARTNER", "PARTNER", "partner-1");
const PARTNER_STAFF = actor("LEGAL_USER", "PARTNER", "partner-2");
const ASSOCIATE = actor("LEGAL_USER", "ASSOCIATE", "assoc-1");

const OWN_MATTER = { id: "m-1", createdById: "partner-1", leadAdminId: "someone-else" };
const OTHER_MATTER = { id: "m-2", createdById: "someone-else", leadAdminId: "partner-1" };
const LEGACY_OWN_MATTER = { id: "m-3", createdById: null, leadAdminId: "partner-1" };

test("role classification distinguishes Administrator, Managing Partner and Partner", () => {
  assert.equal(isSystemAdministrator(ADMIN), true);
  assert.equal(isSystemAdministrator(SUPER_ADMIN), true);
  assert.equal(isSystemAdministrator(MP_DIRECT), false);
  assert.equal(isSystemAdministrator(MP), false);

  assert.equal(isManagingPartner(MP), true);
  assert.equal(isManagingPartner(MP_DIRECT), true);
  assert.equal(isManagingPartner(PARTNER), false);

  assert.equal(hasFullLegalRecordAuthority(ADMIN), true);
  assert.equal(hasFullLegalRecordAuthority(SUPER_ADMIN), true);
  assert.equal(hasFullLegalRecordAuthority(MP), true);
  assert.equal(hasFullLegalRecordAuthority(MP_DIRECT), true);
  assert.equal(hasFullLegalRecordAuthority(PARTNER), false);
  assert.equal(hasFullLegalRecordAuthority(PARTNER_STAFF), false);
  assert.equal(hasFullLegalRecordAuthority(ASSOCIATE), false);
});

test("toLegalActor maps LegalAccessContext shape into LegalActor", () => {
  assert.deepEqual(
    toLegalActor({ admin: { id: "abc", role: "PARTNER" }, legalRole: "PARTNER" }),
    { adminId: "abc", adminRole: "PARTNER", legalRole: "PARTNER" },
  );
});

test("matter creator prefers createdById and falls back to leadAdminId for legacy matters", () => {
  assert.equal(isMatterCreator(OWN_MATTER, "partner-1"), true);
  assert.equal(isMatterCreator(OTHER_MATTER, "partner-1"), false);
  assert.equal(isMatterCreator(LEGACY_OWN_MATTER, "partner-1"), true);
  assert.equal(isMatterCreator(LEGACY_OWN_MATTER, "someone-else"), false);
});

test("Managing Partner and Administrator can edit/delete any matter; Partner only their own", () => {
  for (const privileged of [MP, MP_DIRECT, ADMIN, SUPER_ADMIN]) {
    assert.equal(canEditMatterRecord(privileged, OTHER_MATTER), true);
    assert.equal(canDeleteMatterRecord(privileged, OTHER_MATTER), true);
  }
  for (const partner of [PARTNER, PARTNER_STAFF]) {
    const ownRef = { ...OWN_MATTER, createdById: partner.adminId };
    assert.equal(canEditMatterRecord(partner, ownRef), true);
    assert.equal(canDeleteMatterRecord(partner, ownRef), true);
    assert.equal(canEditMatterRecord(partner, OTHER_MATTER), false);
    assert.equal(canDeleteMatterRecord(partner, OTHER_MATTER), false);
    const legacy = { ...LEGACY_OWN_MATTER, leadAdminId: partner.adminId };
    assert.equal(canEditMatterRecord(partner, legacy), true);
    assert.equal(canDeleteMatterRecord(partner, legacy), true);
  }
  assert.equal(canEditMatterRecord(ASSOCIATE, { ...OWN_MATTER, createdById: ASSOCIATE.adminId }), false);
});

test("matter diary auto-list respects creator scope for Partner and matter scope for others", () => {
  assert.equal(
    canSetMatterDiaryListing(MP, OTHER_MATTER, { inMatterDiaryScope: false }),
    true,
  );
  assert.equal(
    canSetMatterDiaryListing(PARTNER, OWN_MATTER, { inMatterDiaryScope: false }),
    true,
  );
  assert.equal(
    canSetMatterDiaryListing(PARTNER, OTHER_MATTER, { inMatterDiaryScope: true }),
    false,
  );
  assert.equal(
    canSetMatterDiaryListing(ASSOCIATE, OWN_MATTER, { inMatterDiaryScope: true }),
    true,
  );
  assert.equal(
    canSetMatterDiaryListing(ASSOCIATE, OWN_MATTER, { inMatterDiaryScope: false }),
    false,
  );
});

test("diary event edit/delete policy covers creators, schedulers and scope", () => {
  const onOwnMatterByOther = {
    id: "e-1",
    adminUserId: "other-scheduler",
    matterId: OWN_MATTER.id,
    matter: OWN_MATTER,
  };
  const onOtherMatterByPartner = {
    id: "e-2",
    adminUserId: PARTNER.adminId,
    matterId: OTHER_MATTER.id,
    matter: OTHER_MATTER,
  };
  const onOtherMatterByOther = {
    id: "e-3",
    adminUserId: "other-scheduler",
    matterId: OTHER_MATTER.id,
    matter: OTHER_MATTER,
  };
  const generalByOther = {
    id: "e-4",
    adminUserId: "other-scheduler",
    matterId: null,
    matter: null,
  };

  assert.equal(canEditDiaryEventRecord(MP, onOtherMatterByOther, { hasDiaryAccessToMatter: false }), true);
  assert.equal(canDeleteDiaryEventRecord(ADMIN, generalByOther, { hasDiaryAccessToMatter: false }), true);

  assert.equal(canEditDiaryEventRecord(PARTNER, onOwnMatterByOther, { hasDiaryAccessToMatter: false }), true);
  assert.equal(canDeleteDiaryEventRecord(PARTNER, onOwnMatterByOther, { hasDiaryAccessToMatter: false }), true);
  assert.equal(canEditDiaryEventRecord(PARTNER, onOtherMatterByPartner, { hasDiaryAccessToMatter: false }), true);
  assert.equal(canDeleteDiaryEventRecord(PARTNER, onOtherMatterByPartner, { hasDiaryAccessToMatter: false }), true);
  assert.equal(canEditDiaryEventRecord(PARTNER, onOtherMatterByOther, { hasDiaryAccessToMatter: true }), false);
  assert.equal(canDeleteDiaryEventRecord(PARTNER, onOtherMatterByOther, { hasDiaryAccessToMatter: true }), false);
  assert.equal(canEditDiaryEventRecord(PARTNER, generalByOther, { hasDiaryAccessToMatter: false }), false);

  const ownEventOnMatter = { ...onOtherMatterByOther, adminUserId: ASSOCIATE.adminId };
  assert.equal(canEditDiaryEventRecord(ASSOCIATE, ownEventOnMatter, { hasDiaryAccessToMatter: true }), true);
  assert.equal(canEditDiaryEventRecord(ASSOCIATE, ownEventOnMatter, { hasDiaryAccessToMatter: false }), false);
  assert.equal(canEditDiaryEventRecord(ASSOCIATE, onOtherMatterByOther, { hasDiaryAccessToMatter: true }), false);
});

test("task edit and delete distinguish creator, assignee and partner ownership", () => {
  const taskOnOwnMatter = {
    id: "t-1",
    createdById: "other-creator",
    assigneeId: "assignee-x",
    matterId: OWN_MATTER.id,
    matter: OWN_MATTER,
  };
  const taskCreatedByPartnerOnOtherMatter = {
    id: "t-2",
    createdById: PARTNER.adminId,
    assigneeId: "assignee-x",
    matterId: OTHER_MATTER.id,
    matter: OTHER_MATTER,
  };
  const generalAssignedToPartner = {
    id: "t-3",
    createdById: "other-creator",
    assigneeId: PARTNER.adminId,
    matterId: null,
    matter: null,
  };
  const generalCreatedByPartner = { ...generalAssignedToPartner, createdById: PARTNER.adminId, assigneeId: "someone-else" };

  assert.equal(canEditTaskRecord(MP, taskOnOwnMatter, { hasWriteAccessToMatter: false }), true);
  assert.equal(canDeleteTaskRecord(ADMIN, taskOnOwnMatter, { hasWriteAccessToMatter: false }), true);

  assert.equal(canEditTaskRecord(PARTNER, taskOnOwnMatter, { hasWriteAccessToMatter: false }), true);
  assert.equal(canDeleteTaskRecord(PARTNER, taskOnOwnMatter, { hasWriteAccessToMatter: false }), true);
  assert.equal(canEditTaskRecord(PARTNER, taskCreatedByPartnerOnOtherMatter, { hasWriteAccessToMatter: false }), true);
  assert.equal(canDeleteTaskRecord(PARTNER, taskCreatedByPartnerOnOtherMatter, { hasWriteAccessToMatter: false }), true);
  assert.equal(canEditTaskRecord(PARTNER, generalAssignedToPartner, { hasWriteAccessToMatter: false }), true);
  assert.equal(canDeleteTaskRecord(PARTNER, generalAssignedToPartner, { hasWriteAccessToMatter: false }), false);
  assert.equal(canDeleteTaskRecord(PARTNER, generalCreatedByPartner, { hasWriteAccessToMatter: false }), true);

  const matterTaskCreatedByOther = {
    id: "t-4",
    createdById: "other-creator",
    assigneeId: ASSOCIATE.adminId,
    matterId: OTHER_MATTER.id,
    matter: OTHER_MATTER,
  };
  assert.equal(canEditTaskRecord(ASSOCIATE, matterTaskCreatedByOther, { hasWriteAccessToMatter: true }), true);
  assert.equal(canDeleteTaskRecord(ASSOCIATE, matterTaskCreatedByOther, { hasWriteAccessToMatter: true }), false);
  assert.equal(
    canDeleteTaskRecord(ASSOCIATE, { ...matterTaskCreatedByOther, createdById: ASSOCIATE.adminId }, { hasWriteAccessToMatter: true }),
    true,
  );
});

test("client, court, judge, staff and document policies match the requested authority matrix", () => {
  assert.equal(canEditClientRecord(PARTNER), true);
  assert.equal(canEditClientRecord(MP), true);
  assert.equal(canEditClientRecord(ADMIN), true);
  assert.equal(canEditClientRecord(ASSOCIATE), false);

  assert.equal(canDeleteClientRecord(ADMIN, { createdById: "someone-else" }), true);
  assert.equal(canDeleteClientRecord(MP, { createdById: "someone-else" }), true);
  assert.equal(canDeleteClientRecord(PARTNER, { createdById: PARTNER.adminId }), true);
  assert.equal(canDeleteClientRecord(PARTNER, { createdById: "someone-else" }), false);

  assert.equal(canEditCourtOrJudgeRecord(PARTNER), true);
  assert.equal(canEditCourtOrJudgeRecord(MP), true);
  assert.equal(canEditCourtOrJudgeRecord(ASSOCIATE), false);
  assert.equal(canDeleteCourtOrJudgeRecord(PARTNER), false);
  assert.equal(canDeleteCourtOrJudgeRecord(MP), true);
  assert.equal(canDeleteCourtOrJudgeRecord(ADMIN), true);

  assert.equal(canEditStaffRecord(PARTNER), false);
  assert.equal(canDeleteStaffRecord(PARTNER), false);
  assert.equal(canEditStaffRecord(MP), true);
  assert.equal(canDeleteStaffRecord(MP), true);
  assert.equal(canEditStaffRecord(ADMIN), true);
  assert.equal(canDeleteStaffRecord(ADMIN), true);

  const docOnOwnMatter = { uploadedById: "other-uploader", matter: OWN_MATTER };
  const docOnOtherMatterByPartner = { uploadedById: PARTNER.adminId, matter: OTHER_MATTER };
  const docOnOtherMatterByOther = { uploadedById: "other-uploader", matter: OTHER_MATTER };

  assert.equal(canDeleteDocumentRecord(MP, docOnOtherMatterByOther, { hasDocumentAccessToMatter: false }), true);
  assert.equal(canDeleteDocumentRecord(ADMIN, docOnOtherMatterByOther, { hasDocumentAccessToMatter: false }), true);
  assert.equal(canDeleteDocumentRecord(PARTNER, docOnOwnMatter, { hasDocumentAccessToMatter: false }), true);
  assert.equal(canDeleteDocumentRecord(PARTNER, docOnOtherMatterByPartner, { hasDocumentAccessToMatter: false }), true);
  assert.equal(canDeleteDocumentRecord(PARTNER, docOnOtherMatterByOther, { hasDocumentAccessToMatter: true }), false);
  assert.equal(
    canDeleteDocumentRecord(ASSOCIATE, { ...docOnOtherMatterByOther, uploadedById: ASSOCIATE.adminId }, { hasDocumentAccessToMatter: true }),
    true,
  );
  assert.equal(
    canDeleteDocumentRecord(ASSOCIATE, { ...docOnOtherMatterByOther, uploadedById: ASSOCIATE.adminId }, { hasDocumentAccessToMatter: false }),
    false,
  );
});

test("resolveAdminLegalStaffRole combines AdminRole and LegalStaff role by seniority", () => {
  assert.equal(resolveAdminLegalStaffRole("MANAGING_PARTNER", "ASSOCIATE"), "MANAGING_PARTNER");
  assert.equal(resolveAdminLegalStaffRole("MANAGING_PARTNER", null), "MANAGING_PARTNER");
  assert.equal(resolveAdminLegalStaffRole("PARTNER", "MANAGING_PARTNER"), "MANAGING_PARTNER");
  assert.equal(resolveAdminLegalStaffRole("PARTNER", "SENIOR_ASSOCIATE"), "PARTNER");
  assert.equal(resolveAdminLegalStaffRole("PARTNER", null), "PARTNER");
  assert.equal(resolveAdminLegalStaffRole("ASSOCIATE", "PARTNER"), "PARTNER");
  assert.equal(resolveAdminLegalStaffRole("SENIOR_ASSOCIATE", "ASSOCIATE"), "SENIOR_ASSOCIATE");
  assert.equal(resolveAdminLegalStaffRole("TRAINEE_ASSOCIATE", null), "TRAINEE");
  assert.equal(resolveAdminLegalStaffRole("ADMINISTRATIVE_STAFF", null), "ADMINISTRATIVE");
  assert.equal(resolveAdminLegalStaffRole("LEGAL_USER", "PARALEGAL"), "PARALEGAL");
  assert.equal(resolveAdminLegalStaffRole("EDITOR", "ASSOCIATE"), "ASSOCIATE");
  assert.equal(resolveAdminLegalStaffRole("EDITOR", null), null);
  assert.equal(resolveAdminLegalStaffRole("MANAGING_PARTNER", undefined), "MANAGING_PARTNER");
});
