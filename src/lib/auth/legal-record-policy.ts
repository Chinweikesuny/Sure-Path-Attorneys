import type { AdminRole, LegalStaffRole } from "@prisma/client";

export type LegalActor = {
  adminId: string;
  adminRole: AdminRole;
  legalRole: LegalStaffRole | "SUPER_ADMIN";
};

export type MatterOwnershipRef = {
  id: string;
  createdById: string | null;
  leadAdminId: string | null;
};

export type DiaryEventOwnershipRef = {
  id: string;
  adminUserId: string;
  matterId: string | null;
  matter: Pick<MatterOwnershipRef, "createdById" | "leadAdminId"> | null;
};

export type TaskOwnershipRef = {
  id: string;
  createdById: string;
  assigneeId: string | null;
  matterId: string | null;
  matter: Pick<MatterOwnershipRef, "createdById" | "leadAdminId"> | null;
};

export function toLegalActor(context: {
  admin: { id: string; role: AdminRole };
  legalRole: LegalStaffRole | "SUPER_ADMIN";
}): LegalActor {
  return {
    adminId: context.admin.id,
    adminRole: context.admin.role,
    legalRole: context.legalRole,
  };
}

export function isSystemAdministrator(actor: Pick<LegalActor, "adminRole">): boolean {
  return actor.adminRole === "SUPER_ADMIN" || actor.adminRole === "ADMIN";
}

export function isManagingPartner(
  actor: Pick<LegalActor, "adminRole" | "legalRole">,
): boolean {
  return actor.adminRole === "MANAGING_PARTNER" || actor.legalRole === "MANAGING_PARTNER";
}

export function isPartnerUser(
  actor: Pick<LegalActor, "adminRole" | "legalRole">,
): boolean {
  return isManagingPartner(actor) || actor.adminRole === "PARTNER" || actor.legalRole === "PARTNER";
}

export function hasFullLegalRecordAuthority(
  actor: Pick<LegalActor, "adminRole" | "legalRole">,
): boolean {
  return isSystemAdministrator(actor) || isManagingPartner(actor) || actor.legalRole === "SUPER_ADMIN";
}

export function isMatterCreator(
  matter: Pick<MatterOwnershipRef, "createdById" | "leadAdminId">,
  adminId: string,
): boolean {
  if (matter.createdById) return matter.createdById === adminId;
  return matter.leadAdminId === adminId;
}

export function canEditMatterRecord(actor: LegalActor, matter: MatterOwnershipRef): boolean {
  if (hasFullLegalRecordAuthority(actor)) return true;
  return isPartnerUser(actor) && isMatterCreator(matter, actor.adminId);
}

export function canDeleteMatterRecord(actor: LegalActor, matter: MatterOwnershipRef): boolean {
  return canEditMatterRecord(actor, matter);
}

export function canSetMatterDiaryListing(
  actor: LegalActor,
  matter: MatterOwnershipRef,
  opts: { inMatterDiaryScope: boolean },
): boolean {
  if (hasFullLegalRecordAuthority(actor)) return true;
  if (isPartnerUser(actor)) return isMatterCreator(matter, actor.adminId);
  return opts.inMatterDiaryScope;
}

export function canEditDiaryEventRecord(
  actor: LegalActor,
  event: DiaryEventOwnershipRef,
  opts: { hasDiaryAccessToMatter: boolean },
): boolean {
  if (hasFullLegalRecordAuthority(actor)) return true;
  if (isPartnerUser(actor)) {
    if (event.matter && isMatterCreator(event.matter, actor.adminId)) return true;
    return event.adminUserId === actor.adminId;
  }
  if (!event.matterId) return event.adminUserId === actor.adminId;
  return opts.hasDiaryAccessToMatter && event.adminUserId === actor.adminId;
}

export function canDeleteDiaryEventRecord(
  actor: LegalActor,
  event: DiaryEventOwnershipRef,
  opts: { hasDiaryAccessToMatter: boolean },
): boolean {
  return canEditDiaryEventRecord(actor, event, opts);
}

export function canEditTaskRecord(
  actor: LegalActor,
  task: TaskOwnershipRef,
  opts: { hasWriteAccessToMatter: boolean },
): boolean {
  if (hasFullLegalRecordAuthority(actor)) return true;
  if (isPartnerUser(actor)) {
    if (task.matter && isMatterCreator(task.matter, actor.adminId)) return true;
    if (task.createdById === actor.adminId) return true;
    return task.matterId === null && task.assigneeId === actor.adminId;
  }
  if (!task.matterId) {
    return task.createdById === actor.adminId || task.assigneeId === actor.adminId;
  }
  return opts.hasWriteAccessToMatter;
}

export function canDeleteTaskRecord(
  actor: LegalActor,
  task: TaskOwnershipRef,
  opts: { hasWriteAccessToMatter: boolean },
): boolean {
  if (hasFullLegalRecordAuthority(actor)) return true;
  if (isPartnerUser(actor)) {
    if (task.matter && isMatterCreator(task.matter, actor.adminId)) return true;
    return task.createdById === actor.adminId;
  }
  if (!task.matterId) return task.createdById === actor.adminId;
  return opts.hasWriteAccessToMatter && task.createdById === actor.adminId;
}

export function canEditClientRecord(actor: LegalActor): boolean {
  return hasFullLegalRecordAuthority(actor) || isPartnerUser(actor);
}

export function canDeleteClientRecord(
  actor: LegalActor,
  client: { createdById: string | null },
): boolean {
  if (hasFullLegalRecordAuthority(actor)) return true;
  return isPartnerUser(actor) && client.createdById === actor.adminId;
}

export function canEditCourtOrJudgeRecord(actor: LegalActor): boolean {
  return canEditClientRecord(actor);
}

export function canDeleteCourtOrJudgeRecord(actor: LegalActor): boolean {
  return hasFullLegalRecordAuthority(actor);
}

export function canEditStaffRecord(actor: LegalActor): boolean {
  return hasFullLegalRecordAuthority(actor);
}

export function canDeleteStaffRecord(actor: LegalActor): boolean {
  return hasFullLegalRecordAuthority(actor);
}

export function canDeleteDocumentRecord(
  actor: LegalActor,
  document: {
    uploadedById: string;
    matter: Pick<MatterOwnershipRef, "createdById" | "leadAdminId"> | null;
  },
  opts: { hasDocumentAccessToMatter: boolean },
): boolean {
  if (hasFullLegalRecordAuthority(actor)) return true;
  if (isPartnerUser(actor)) {
    if (document.matter && isMatterCreator(document.matter, actor.adminId)) return true;
    return document.uploadedById === actor.adminId;
  }
  return opts.hasDocumentAccessToMatter && document.uploadedById === actor.adminId;
}
