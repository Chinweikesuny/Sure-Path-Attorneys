"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  ClientType,
  DiaryEventStatus,
  DiaryEventType,
  LegalStaffRole,
  MatterMemberRole,
  MatterPriority,
  MatterStatus,
  MatterType,
  PartySide,
  StaffStatus,
  TaskStatus,
  type Prisma,
} from "@prisma/client";
import { db } from "@/lib/db";
import {
  canAccessMatterInScope,
  isFirmWideLegalRole,
  requireLegalPermission,
} from "@/lib/auth/legal-access";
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
  isPartnerUser,
  toLegalActor,
} from "@/lib/auth/legal-record-policy";
import {
  lagosYear,
  matterNumberPrefix,
  nextMatterNumber,
} from "@/lib/legal-operations/matter-number";
import {
  defaultMatterDiaryEventType,
  defaultMatterDiaryStart,
  MATTER_DIARY_SYNC_TAG,
} from "@/lib/legal-operations/matter-diary";

function parseLocalDateTime(raw: string): Date | null {
  if (!raw) return null;
  const date = new Date(raw.length === 16 ? raw + ":00+01:00" : raw + "+01:00");
  return Number.isNaN(date.getTime()) ? null : date;
}

function parseDateOnly(raw: string): Date | null {
  if (!raw) return null;
  const date = new Date(raw + "T00:00:00+01:00");
  return Number.isNaN(date.getTime()) ? null : date;
}

function value(data: FormData, key: string): string {
  const item = data.get(key);
  return typeof item === "string" ? item.trim() : "";
}

function enumValue<T extends string>(values: readonly T[], raw: string): T | null {
  return values.includes(raw as T) ? (raw as T) : null;
}

async function recordMatterActivity(input: {
  matterId: string;
  actorId: string;
  title: string;
  description?: string | null;
}) {
  return db.activities.create({
    data: {
      matterId: input.matterId,
      kind: "NOTE",
      title: input.title,
      description: input.description ?? null,
      status: "COMPLETED",
      createdById: input.actorId,
    },
  });
}

async function requireActiveLegalAccount(adminUserId: string) {
  const account = await db.adminUser.findFirst({
    where: {
      id: adminUserId,
      role: { not: "EDITOR" },
      status: "ACTIVE",
    },
    select: { id: true },
  });
  if (!account) throw new Error("Select an active internal account.");
  return account;
}

async function requireMatterMember(matterId: string, adminUserId: string) {
  const membership = await db.matter_members.findUnique({
    where: { matterId_adminUserId: { matterId, adminUserId } },
    select: { id: true },
  });
  if (!membership) throw new Error("The selected staff member must be assigned to this matter.");
}

export async function createLegalStaff(data: FormData) {
  const current = await requireLegalPermission("LEGAL_STAFF_MANAGE");
  const firstName = value(data, "firstName");
  const lastName = value(data, "lastName");
  const jobTitle = value(data, "jobTitle");
  const role = enumValue(Object.values(LegalStaffRole), value(data, "role"));
  if (!firstName || !lastName || !jobTitle || !role) {
    throw new Error("Complete the required staff fields.");
  }
  const staff = await db.legalStaff.create({
    data: {
      firstName,
      lastName,
      jobTitle,
      role,
      otherNames: value(data, "otherNames") || null,
      staffCode: value(data, "staffCode") || null,
      workEmail: value(data, "workEmail") || null,
      workPhone: value(data, "workPhone") || null,
      officeLocation: value(data, "officeLocation") || null,
      status: "ACTIVE",
    },
  });
  await db.auditLog.create({
    data: {
      actorId: current.admin.id,
      action: "LEGAL_STAFF_CREATED",
      entityType: "LegalStaff",
      entityId: staff.id,
    },
  });
  revalidatePath("/admin/legal-operations");
  revalidatePath("/admin/legal-operations/staff");
  revalidatePath("/admin");
  redirect("/admin/legal-operations/staff");
}

export async function linkLegalStaffAccount(data: FormData) {
  const current = await requireLegalPermission("LEGAL_STAFF_MANAGE");
  const staffId = value(data, "staffId");
  const adminUserId = value(data, "adminUserId");
  if (!staffId) throw new Error("Select a staff record.");

  const staff = await db.legalStaff.findUnique({
    where: { id: staffId },
    select: { id: true, workEmail: true },
  });
  if (!staff) throw new Error("Staff record not found.");

  let linkedAccountId: string | null = null;
  if (adminUserId) {
    const account = await db.adminUser.findUnique({
      where: { id: adminUserId },
      select: { id: true, email: true, role: true, status: true },
    });
    if (
      !account ||
      !["LEGAL_USER", "ADMIN", "SUPER_ADMIN", "MANAGING_PARTNER", "PARTNER"].includes(account.role) ||
      !["ACTIVE", "INVITED"].includes(account.status)
    ) {
      throw new Error("Only active or invited Legal User, Partner, Managing Partner or Administrator accounts may be linked.");
    }
    if (!staff.workEmail || staff.workEmail.trim().toLowerCase() !== account.email.trim().toLowerCase()) {
      throw new Error("The login email must match the staff record work email.");
    }
    const existingProfile = await db.legalStaff.findFirst({
      where: { adminUserId: account.id, id: { not: staffId } },
      select: { id: true },
    });
    if (existingProfile) throw new Error("This login is already linked to another staff record.");
    linkedAccountId = account.id;
  }

  await db.legalStaff.update({ where: { id: staffId }, data: { adminUserId: linkedAccountId } });
  await db.auditLog.create({
    data: {
      actorId: current.admin.id,
      action: linkedAccountId ? "LEGAL_STAFF_ACCOUNT_LINKED" : "LEGAL_STAFF_ACCOUNT_UNLINKED",
      entityType: "LegalStaff",
      entityId: staffId,
      metadata: { adminUserId: linkedAccountId },
    },
  });
  revalidatePath("/admin/legal-operations");
  revalidatePath("/admin/legal-operations/staff");
  revalidatePath("/admin");
  redirect("/admin/legal-operations/staff");
}

export async function createLegalClient(data: FormData) {
  const current = await requireLegalPermission("CLIENT_MANAGE");
  const name = value(data, "name");
  const type = enumValue(Object.values(ClientType), value(data, "type")) ?? ClientType.INDIVIDUAL;
  if (!name) throw new Error("Client name is required.");
  const client = await db.client.create({
    data: {
      name,
      type,
      email: value(data, "email") || null,
      phone: value(data, "phone") || null,
      address: value(data, "address") || null,
      contactPerson: value(data, "contactPerson") || null,
      notes: value(data, "notes") || null,
      createdBy: { connect: { id: current.admin.id } },
    },
  });
  await db.auditLog.create({
    data: {
      actorId: current.admin.id,
      action: "CLIENT_CREATED",
      entityType: "Client",
      entityId: client.id,
    },
  });
  revalidatePath("/admin/legal-operations");
  revalidatePath("/admin/legal-operations/clients");
  revalidatePath("/admin");
  redirect("/admin/legal-operations/clients");
}

export async function createLegalMatter(data: FormData) {
  const current = await requireLegalPermission("MATTER_MANAGE");
  const title = value(data, "title");
  const matterType = enumValue(Object.values(MatterType), value(data, "matterType"));
  const newClientName = value(data, "newClientName");
  let clientId = value(data, "clientId");
  if (!title || !matterType || (!clientId && !newClientName)) {
    throw new Error("Provide a title, matter type and client.");
  }

  if (newClientName) {
    const newClient = await db.client.create({
      data: {
        name: newClientName,
        type: ClientType.INDIVIDUAL,
        createdBy: { connect: { id: current.admin.id } },
      },
      select: { id: true },
    });
    clientId = newClient.id;
    await db.auditLog.create({
      data: {
        actorId: current.admin.id,
        action: "CLIENT_CREATED",
        entityType: "Client",
        entityId: newClient.id,
      },
    });
  }

  const client = await db.client.findUnique({
    where: { id: clientId },
    select: { id: true },
  });
  if (!client) throw new Error("The selected client record was not found.");

  const newCourtName = value(data, "newCourtName");
  let courtId = value(data, "courtId") || null;
  if (newCourtName) {
    const existingCourt = await db.court.findFirst({
      where: { name: { equals: newCourtName, mode: "insensitive" } },
      select: { id: true },
    });
    if (existingCourt) {
      courtId = existingCourt.id;
    } else {
      const createdCourt = await db.court.create({
        data: { name: newCourtName },
        select: { id: true },
      });
      courtId = createdCourt.id;
    }
  }

  const judgeIdRaw = value(data, "judgeId");
  const newJudgeName = value(data, "newJudgeName");
  let judgeId = judgeIdRaw || null;
  if (newJudgeName) {
    const existing = await db.judge.findFirst({ where: { name: { equals: newJudgeName, mode: "insensitive" } }, select: { id: true } });
    if (existing) {
      judgeId = existing.id;
    } else {
      const createdJudge = await db.judge.create({
        data: {
          name: newJudgeName,
          court: courtId ? { connect: { id: courtId } } : undefined,
        },
      });
      judgeId = createdJudge.id;
    }
  }

  const prefix = matterNumberPrefix(matterType, lagosYear());
  const matter = await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(2026001, hashtext(${prefix}))::text`;
    const existing = await tx.matter.findMany({
      where: { number: { startsWith: prefix } },
      select: { number: true },
    });
    const number = nextMatterNumber(
      prefix,
      existing.map((row) => row.number),
    );
    return tx.matter.create({
      data: {
        number,
        title,
        matterType,
        description: value(data, "description") || null,
        suitNumber: value(data, "suitNumber") || null,
        filingDate: parseDateOnly(value(data, "filingDate")),
        limitationDate: parseDateOnly(value(data, "limitationDate")),
        opposingCounsel: value(data, "opposingCounsel") || null,
        client: { connect: { id: clientId } },
        court: courtId ? { connect: { id: courtId } } : undefined,
        judge: judgeId ? { connect: { id: judgeId } } : undefined,
        practiceArea: value(data, "practiceAreaId")
          ? { connect: { id: value(data, "practiceAreaId") } }
          : undefined,
        leadAdmin: { connect: { id: current.admin.id } },
        createdBy: { connect: { id: current.admin.id } },
        status: MatterStatus.OPEN,
      },
    });
  });
  await recordMatterActivity({
    matterId: matter.id,
    actorId: current.admin.id,
    title: "Matter registered: " + matter.title,
    description: matter.number,
  });
  await db.auditLog.create({
    data: {
      actorId: current.admin.id,
      action: "MATTER_CREATED",
      entityType: "Matter",
      entityId: matter.id,
      matterId: matter.id,
      metadata: { number: matter.number, matterType: matter.matterType },
    },
  });
  revalidatePath("/admin/legal-operations");
  revalidatePath("/admin/legal-operations/clients");
  revalidatePath("/admin/legal-operations/courts");
  revalidatePath("/admin/legal-operations/matters");
  revalidatePath("/admin/legal-operations/matters/new");
  revalidatePath("/admin");
  redirect("/admin/legal-operations/matters/" + matter.id);
}

export async function createCourt(data: FormData) {
  const current = await requireLegalPermission("COURT_MANAGE");
  const name = value(data, "name");
  if (!name) throw new Error("Court name is required.");
  const court = await db.court.create({
    data: {
      name,
      level: value(data, "level") || null,
      location: value(data, "location") || null,
      jurisdiction: value(data, "jurisdiction") || null,
      notes: value(data, "notes") || null,
    },
  });
  await db.auditLog.create({
    data: { actorId: current.admin.id, action: "COURT_CREATED", entityType: "Court", entityId: court.id },
  });
  revalidatePath("/admin/legal-operations/courts");
  revalidatePath("/admin");
  redirect("/admin/legal-operations/courts");
}

export async function createJudge(data: FormData) {
  const current = await requireLegalPermission("COURT_MANAGE");
  const name = value(data, "name");
  if (!name) throw new Error("Judge name is required.");
  const judge = await db.judge.create({
    data: {
      name,
      court: value(data, "courtId") ? { connect: { id: value(data, "courtId") } } : undefined,
      notes: value(data, "notes") || null,
    },
  });
  await db.auditLog.create({
    data: { actorId: current.admin.id, action: "JUDGE_CREATED", entityType: "Judge", entityId: judge.id },
  });
  revalidatePath("/admin/legal-operations/courts");
  revalidatePath("/admin");
  redirect("/admin/legal-operations/courts");
}

export async function createDiaryEvent(data: FormData) {
  const current = await requireLegalPermission("DIARY_MANAGE");
  const title = value(data, "title");
  const eventType = enumValue(Object.values(DiaryEventType), value(data, "eventType"));
  const startsAt = parseLocalDateTime(value(data, "startsAt"));
  const endsAt = parseLocalDateTime(value(data, "endsAt"));
  if (!title || !eventType || !startsAt || (endsAt && endsAt <= startsAt)) {
    throw new Error("Provide a title, event type and valid event dates.");
  }

  const matterId = value(data, "matterId");
  if (matterId) await requireLegalPermission("DIARY_MANAGE", { matterId });
  else if (!isFirmWideLegalRole(current)) {
    throw new Error("A diary event must be linked to a matter assigned to you.");
  }

  const assignedStaffId = value(data, "assignedStaffId");
  if (matterId && assignedStaffId) {
    const staff = await db.legalStaff.findFirst({
      where: { id: assignedStaffId, status: "ACTIVE" },
      select: { id: true, adminUserId: true },
    });
    if (!staff?.adminUserId) throw new Error("The selected staff member must have a linked Legal User account.");
    await requireMatterMember(matterId, staff.adminUserId);
  }

  const event = await db.calendar_events.create({
    data: {
      title,
      eventType,
      status: DiaryEventStatus.SCHEDULED,
      startAt: startsAt,
      endAt: endsAt,
      allDay: value(data, "allDay") === "on",
      reminderAt: parseLocalDateTime(value(data, "reminderAt")),
      description: value(data, "description") || null,
      location: value(data, "location") || null,
      courtroom: value(data, "courtroom") || null,
      matter: matterId ? { connect: { id: matterId } } : undefined,
      court: value(data, "courtId") ? { connect: { id: value(data, "courtId") } } : undefined,
      judge: value(data, "judgeId") ? { connect: { id: value(data, "judgeId") } } : undefined,
      assignedStaff: assignedStaffId ? { connect: { id: assignedStaffId } } : undefined,
      adminUser: { connect: { id: current.admin.id } },
    },
  });
  await db.auditLog.create({
    data: {
      actorId: current.admin.id,
      action: "DIARY_EVENT_CREATED",
      entityType: "CalendarEvent",
      entityId: event.id,
      matterId: event.matterId,
    },
  });
  revalidatePath("/admin/legal-operations/diary");
  revalidatePath("/admin");
  redirect("/admin/legal-operations/diary");
}

export async function setMatterDiaryListing(data: FormData) {
  const current = await requireLegalPermission("DIARY_MANAGE");
  const matterId = value(data, "matterId");
  if (!matterId) throw new Error("A matter is required.");

  const matter = await db.matter.findUnique({
    where: { id: matterId },
    select: {
      id: true,
      number: true,
      title: true,
      matterType: true,
      courtId: true,
      judgeId: true,
      limitationDate: true,
      createdById: true,
      leadAdminId: true,
      court: { select: { location: true } },
    },
  });
  if (!matter) throw new Error("Matter not found.");
  const actor = toLegalActor(current);
  const inMatterDiaryScope =
    hasFullLegalRecordAuthority(actor) || isPartnerUser(actor)
      ? false
      : await canAccessMatterInScope(current, "DIARY_MANAGE", matterId, MatterMemberRole.WRITE);
  if (!canSetMatterDiaryListing(actor, matter, { inMatterDiaryScope })) {
    redirect("/admin/unauthorized");
  }

  const existing = await db.calendar_events.findMany({
    where: { matterId, externalEventId: MATTER_DIARY_SYNC_TAG },
    select: { id: true },
    orderBy: { createdAt: "asc" },
  });

  const revalidateDiaryPaths = () => {
    revalidatePath("/admin");
    revalidatePath("/admin/legal-operations");
    revalidatePath("/admin/legal-operations/diary");
    revalidatePath("/admin/legal-operations/matters/" + matterId);
  };

  if (value(data, "listed") !== "on") {
    if (existing.length) {
      await db.calendar_events.deleteMany({
        where: { matterId, externalEventId: MATTER_DIARY_SYNC_TAG },
      });
      await recordMatterActivity({
        matterId,
        actorId: current.admin.id,
        title: "Removed automatic Court diary listing",
        description: matter.title,
      });
      await db.auditLog.create({
        data: {
          actorId: current.admin.id,
          action: "MATTER_DIARY_LISTING_REMOVED",
          entityType: "Matter",
          entityId: matterId,
          matterId,
        },
      });
      revalidateDiaryPaths();
    }
    redirect("/admin/legal-operations/matters/" + matterId + "?diarySync=removed#diary");
  }

  const rawStartsAt = value(data, "startsAt");
  const parsedStartsAt = parseLocalDateTime(rawStartsAt);
  if (rawStartsAt && !parsedStartsAt) throw new Error("Provide a valid diary date and time.");
  const startsAt = parsedStartsAt ?? defaultMatterDiaryStart(matter.limitationDate);
  const eventType =
    enumValue(Object.values(DiaryEventType), value(data, "eventType")) ??
    defaultMatterDiaryEventType(matter.matterType);
  const title = value(data, "title") || matter.title;
  const assignedStaffId = value(data, "assignedStaffId");

  if (assignedStaffId) {
    const staff = await db.legalStaff.findFirst({
      where: { id: assignedStaffId, status: "ACTIVE" },
      select: { id: true, adminUserId: true },
    });
    if (!staff?.adminUserId) {
      throw new Error("The selected staff member must have a linked Legal User account.");
    }
    await requireMatterMember(matterId, staff.adminUserId);
  }

  const sharedData = {
    title,
    eventType,
    status: DiaryEventStatus.SCHEDULED,
    startAt: startsAt,
    allDay: value(data, "allDay") === "on",
    location: matter.court?.location ?? null,
    matterId,
    courtId: matter.courtId,
    judgeId: matter.judgeId,
    assignedStaffId: assignedStaffId || null,
  };

  let eventId: string;
  let syncOutcome: "added" | "updated";
  if (existing.length) {
    const updated = await db.calendar_events.update({
      where: { id: existing[0].id },
      data: sharedData,
      select: { id: true },
    });
    if (existing.length > 1) {
      await db.calendar_events.deleteMany({
        where: { id: { in: existing.slice(1).map((row) => row.id) } },
      });
    }
    eventId = updated.id;
    syncOutcome = "updated";
  } else {
    const created = await db.calendar_events.create({
      data: {
        ...sharedData,
        externalEventId: MATTER_DIARY_SYNC_TAG,
        adminUserId: current.admin.id,
      },
      select: { id: true },
    });
    eventId = created.id;
    syncOutcome = "added";
  }

  await recordMatterActivity({
    matterId,
    actorId: current.admin.id,
    title:
      (syncOutcome === "added" ? "Added to Court diary: " : "Updated Court diary listing: ") + title,
    description: eventType + " at " + startsAt.toISOString(),
  });
  await db.auditLog.create({
    data: {
      actorId: current.admin.id,
      action: syncOutcome === "added" ? "MATTER_DIARY_LISTING_ADDED" : "MATTER_DIARY_LISTING_UPDATED",
      entityType: "CalendarEvent",
      entityId: eventId,
      matterId,
      metadata: { startAt: startsAt.toISOString(), eventType, matterNumber: matter.number },
    },
  });
  revalidateDiaryPaths();
  redirect("/admin/legal-operations/matters/" + matterId + "?diarySync=" + syncOutcome + "#diary");
}

export async function createMatterTask(data: FormData) {
  const current = await requireLegalPermission("TASK_MANAGE");
  const title = value(data, "title");
  if (!title) throw new Error("Task title is required.");
  const matterId = value(data, "matterId");
  if (matterId) await requireLegalPermission("TASK_MANAGE", { matterId });
  else if (!isFirmWideLegalRole(current)) {
    throw new Error("A general firm task can only be created by a partner.");
  }

  const assignedAdminId = value(data, "assignedAdminId");
  if (assignedAdminId) {
    await requireActiveLegalAccount(assignedAdminId);
    if (matterId) await requireMatterMember(matterId, assignedAdminId);
  }
  const priority = enumValue(Object.values(MatterPriority), value(data, "priority")) ?? MatterPriority.MEDIUM;
  const task = await db.activities.create({
    data: {
      kind: "TASK",
      title,
      description: value(data, "description") || null,
      priority,
      dueAt: parseLocalDateTime(value(data, "dueAt")),
      matter: matterId ? { connect: { id: matterId } } : undefined,
      assignee: assignedAdminId ? { connect: { id: assignedAdminId } } : undefined,
      createdBy: { connect: { id: current.admin.id } },
    },
  });
  await db.auditLog.create({
    data: {
      actorId: current.admin.id,
      action: "MATTER_TASK_CREATED",
      entityType: "Activity",
      entityId: task.id,
      matterId: task.matterId,
    },
  });
  revalidatePath("/admin/legal-operations/tasks");
  revalidatePath("/admin");
  redirect("/admin/legal-operations/tasks");
}

export async function updateMatterTaskStatus(data: FormData) {
  const current = await requireLegalPermission("TASK_MANAGE");
  const id = value(data, "taskId");
  const status = enumValue(Object.values(TaskStatus), value(data, "status"));
  if (!id || !status) throw new Error("Invalid task update.");
  const existingTask = await db.activities.findFirst({
    where: { id, kind: "TASK" },
    select: { id: true, matterId: true, assigneeId: true },
  });
  if (!existingTask) throw new Error("Task not found.");
  const taskAccess = await requireLegalPermission("TASK_MANAGE", {
    matterId: existingTask.matterId ?? undefined,
  });
  if (
    !existingTask.matterId &&
    !isFirmWideLegalRole(taskAccess) &&
    existingTask.assigneeId !== taskAccess.admin.id
  ) {
    throw new Error("You may only update a general task assigned to you.");
  }

  const task = await db.activities.update({
    where: { id },
    data: { status, completedAt: status === TaskStatus.COMPLETED ? new Date() : null },
  });
  if (task.matterId) {
    await recordMatterActivity({
      matterId: task.matterId,
      actorId: current.admin.id,
      title: "Task status changed: " + task.title,
      description: status,
    });
  }
  await db.auditLog.create({
    data: {
      actorId: current.admin.id,
      action: "MATTER_TASK_STATUS_CHANGED",
      entityType: "Activity",
      entityId: task.id,
      matterId: task.matterId,
      metadata: { status },
    },
  });
  revalidatePath("/admin/legal-operations/tasks");
  if (task.matterId) revalidatePath("/admin/legal-operations/matters/" + task.matterId);
  revalidatePath("/admin");
  redirect("/admin/legal-operations/tasks");
}

export async function updateMatterTask(data: FormData) {
  const current = await requireLegalPermission("TASK_MANAGE");
  const id = value(data, "taskId");
  if (!id) throw new Error("Invalid task update.");

  const existingTask = await db.activities.findFirst({
    where: { id, kind: "TASK" },
    select: {
      id: true,
      title: true,
      matterId: true,
      assigneeId: true,
      createdById: true,
      status: true,
      completedAt: true,
      matter: { select: { id: true, createdById: true, leadAdminId: true } },
    },
  });
  if (!existingTask) throw new Error("Task not found.");

  const hasWriteAccessToMatter = existingTask.matterId
    ? await canAccessMatterInScope(current, "TASK_MANAGE", existingTask.matterId, MatterMemberRole.WRITE)
    : false;
  if (
    !canEditTaskRecord(
      toLegalActor(current),
      {
        id: existingTask.id,
        createdById: existingTask.createdById,
        assigneeId: existingTask.assigneeId,
        matterId: existingTask.matterId,
        matter: existingTask.matter,
      },
      { hasWriteAccessToMatter },
    )
  ) {
    redirect("/admin/unauthorized");
  }

  const title = value(data, "title");
  if (!title) throw new Error("Task title is required.");

  const matterId = value(data, "matterId");
  if (matterId) await requireLegalPermission("TASK_MANAGE", { matterId });
  else if (!isFirmWideLegalRole(current)) {
    throw new Error("A general firm task can only be set by a partner.");
  }

  const assignedAdminId = value(data, "assignedAdminId");
  if (assignedAdminId) {
    const relationChanged =
      assignedAdminId !== existingTask.assigneeId || matterId !== existingTask.matterId;
    if (relationChanged) {
      await requireActiveLegalAccount(assignedAdminId);
      if (matterId) await requireMatterMember(matterId, assignedAdminId);
    }
  }

  const priority =
    enumValue(Object.values(MatterPriority), value(data, "priority")) ?? MatterPriority.MEDIUM;
  const status =
    enumValue(Object.values(TaskStatus), value(data, "status")) ?? existingTask.status;
  const rawDueAt = value(data, "dueAt");
  const dueAt = parseLocalDateTime(rawDueAt);
  if (rawDueAt && !dueAt) throw new Error("Provide a valid due date.");

  const task = await db.activities.update({
    where: { id },
    data: {
      title,
      description: value(data, "description") || null,
      priority,
      status,
      completedAt: status === TaskStatus.COMPLETED ? existingTask.completedAt ?? new Date() : null,
      dueAt,
      matterId: matterId || null,
      assigneeId: assignedAdminId || null,
    },
  });

  if (task.matterId) {
    await recordMatterActivity({
      matterId: task.matterId,
      actorId: current.admin.id,
      title: "Task updated: " + task.title,
      description:
        "Status: " + task.status + "; priority: " + task.priority + (dueAt ? "" : "; no due date"),
    });
  }
  if (existingTask.matterId && existingTask.matterId !== task.matterId) {
    await recordMatterActivity({
      matterId: existingTask.matterId,
      actorId: current.admin.id,
      title: "Task reassigned to another matter: " + existingTask.title,
      description: task.matterId ? "Moved to matter " + task.matterId : "Moved to general firm tasks",
    });
  }
  await db.auditLog.create({
    data: {
      actorId: current.admin.id,
      action: "MATTER_TASK_UPDATED",
      entityType: "Activity",
      entityId: task.id,
      matterId: task.matterId,
      metadata: {
        status: task.status,
        priority: task.priority,
        matterId: task.matterId,
        previousMatterId: existingTask.matterId,
        dueAt: task.dueAt ? task.dueAt.toISOString() : null,
      },
    },
  });

  revalidatePath("/admin/legal-operations/tasks");
  revalidatePath("/admin");
  if (task.matterId) revalidatePath("/admin/legal-operations/matters/" + task.matterId);
  if (existingTask.matterId && existingTask.matterId !== task.matterId) {
    revalidatePath("/admin/legal-operations/matters/" + existingTask.matterId);
  }
  const rawReturnTo = value(data, "returnTo");
  const returnTo =
    rawReturnTo.startsWith("/admin/") && !rawReturnTo.startsWith("//")
      ? rawReturnTo
      : "/admin/legal-operations/tasks";
  redirect(returnTo);
}

export async function addMatterNote(data: FormData) {
  const current = await requireLegalPermission("ACTIVITY_MANAGE");
  const matterId = value(data, "matterId");
  const summary = value(data, "summary");
  const details = value(data, "details");
  if (!matterId || !summary) throw new Error("A matter and activity summary are required.");
  await requireLegalPermission("ACTIVITY_MANAGE", { matterId });

  const activity = await db.activities.create({
    data: {
      matterId,
      kind: "NOTE",
      title: summary,
      description: details || null,
      status: "COMPLETED",
      createdById: current.admin.id,
    },
  });
  await db.auditLog.create({
    data: {
      actorId: current.admin.id,
      action: "MATTER_NOTE_ADDED",
      entityType: "Activity",
      entityId: activity.id,
      matterId,
    },
  });
  revalidatePath("/admin/legal-operations/matters/" + matterId);
  revalidatePath("/admin");
  redirect("/admin/legal-operations/matters/" + matterId);
}

export async function assignMatterStaff(data: FormData) {
  const current = await requireLegalPermission("MATTER_MANAGE");
  const matterId = value(data, "matterId");
  const adminUserId = value(data, "adminUserId");
  const role = enumValue(Object.values(MatterMemberRole), value(data, "role"));
  if (!matterId || !adminUserId || !role) throw new Error("Select a matter, staff member and access level.");
  const matterForTeam = await requireMatterRef(matterId);
  if (!canEditMatterRecord(toLegalActor(current), matterForTeam)) {
    redirect("/admin/unauthorized");
  }
  await requireActiveLegalAccount(adminUserId);

  await db.matter_members.upsert({
    where: { matterId_adminUserId: { matterId, adminUserId } },
    create: { matterId, adminUserId, role, addedById: current.admin.id },
    update: { role, addedById: current.admin.id },
  });
  await recordMatterActivity({
    matterId,
    actorId: current.admin.id,
    title: "Matter team updated",
    description: "Matter access granted: " + role,
  });
  await db.auditLog.create({
    data: {
      actorId: current.admin.id,
      action: "MATTER_STAFF_ASSIGNED",
      entityType: "Matter",
      entityId: matterId,
      matterId,
      metadata: { adminUserId, role },
    },
  });
  revalidatePath("/admin/legal-operations/matters/" + matterId);
  revalidatePath("/admin/legal-operations/matters");
  revalidatePath("/admin");
  redirect("/admin/legal-operations/matters/" + matterId);
}

export async function addMatterParty(data: FormData) {
  const current = await requireLegalPermission("MATTER_MANAGE");
  const matterId = value(data, "matterId");
  const name = value(data, "name");
  const type = enumValue(Object.values(ClientType), value(data, "type")) ?? ClientType.INDIVIDUAL;
  const side = enumValue(Object.values(PartySide), value(data, "side"));
  if (!matterId || !name || !side) throw new Error("Provide the party name and side.");
  const matterForParty = await requireMatterRef(matterId);
  if (!canEditMatterRecord(toLegalActor(current), matterForParty)) {
    redirect("/admin/unauthorized");
  }

  const party = await db.$transaction(async (tx) => {
    const opposingParty = await tx.opposing_parties.create({
      data: {
        name,
        type,
        email: value(data, "email") || null,
        phone: value(data, "phone") || null,
        notes: value(data, "notes") || null,
      },
    });
    const matterParty = await tx.matterParty.create({
      data: {
        matterId,
        opposingPartyId: opposingParty.id,
        side,
      },
    });
    const counselName = value(data, "counselName");
    if (counselName) {
      const lawyer = await tx.lawyers.create({
        data: {
          name: counselName,
          firm: value(data, "counselFirm") || null,
        },
      });
      await tx.matter_counsel.create({
        data: { matterId, lawyerId: lawyer.id, roleLabel: "Opposing counsel" },
      });
    }
    return matterParty;
  });
  await recordMatterActivity({
    matterId,
    actorId: current.admin.id,
    title: "Matter party added: " + name,
    description: side,
  });
  await db.auditLog.create({
    data: {
      actorId: current.admin.id,
      action: "MATTER_PARTY_ADDED",
      entityType: "MatterParty",
      entityId: party.id,
      matterId,
    },
  });
  revalidatePath("/admin/legal-operations/matters/" + matterId);
  revalidatePath("/admin");
  redirect("/admin/legal-operations/matters/" + matterId);
}

export async function updateMatterRecord(data: FormData) {
  const current = await requireLegalPermission("MATTER_MANAGE");
  const matterId = value(data, "matterId");
  const title = value(data, "title");
  const status = enumValue(Object.values(MatterStatus), value(data, "status"));
  const matterType = enumValue(Object.values(MatterType), value(data, "matterType"));
  if (!matterId || !title || !status || !matterType) {
    throw new Error("Complete the required matter fields.");
  }
  const existingMatter = await db.matter.findUnique({
    where: { id: matterId },
    select: {
      id: true,
      number: true,
      title: true,
      closedAt: true,
      createdById: true,
      leadAdminId: true,
      courtId: true,
      judgeId: true,
    },
  });
  if (!existingMatter) throw new Error("Matter not found.");
  const actor = toLegalActor(current);
  if (!canEditMatterRecord(actor, existingMatter)) redirect("/admin/unauthorized");

  const nextCourtId = data.has("courtId") ? value(data, "courtId") || null : existingMatter.courtId;
  const nextJudgeId = data.has("judgeId") ? value(data, "judgeId") || null : existingMatter.judgeId;
  if (nextCourtId && !(await db.court.findUnique({ where: { id: nextCourtId }, select: { id: true } }))) {
    throw new Error("The selected court was not found.");
  }
  if (nextJudgeId && !(await db.judge.findUnique({ where: { id: nextJudgeId }, select: { id: true } }))) {
    throw new Error("The selected judge was not found.");
  }

  let leadAdminId = existingMatter.leadAdminId;
  if (hasFullLegalRecordAuthority(actor) && data.has("leadAdminId")) {
    const requestedLeadId = value(data, "leadAdminId");
    if (requestedLeadId) {
      const leadAccount = await db.adminUser.findFirst({
        where: { id: requestedLeadId, status: "ACTIVE", role: { not: "EDITOR" } },
        select: { id: true },
      });
      if (!leadAccount) throw new Error("The selected lead administrator is not an active account.");
      leadAdminId = leadAccount.id;
    }
  }

  const matter = await db.matter.update({
    where: { id: matterId },
    data: {
      title,
      status,
      matterType,
      courtId: nextCourtId,
      judgeId: nextJudgeId,
      leadAdminId,
      suitNumber: value(data, "suitNumber") || null,
      filingDate: parseDateOnly(value(data, "filingDate")),
      limitationDate: parseDateOnly(value(data, "limitationDate")),
      opposingCounsel: value(data, "opposingCounsel") || null,
      practiceAreaId: value(data, "practiceAreaId") || null,
      closedAt:
        status === MatterStatus.CLOSED
          ? existingMatter.closedAt ?? new Date()
          : null,
    },
  });
  await recordMatterActivity({
    matterId,
    actorId: current.admin.id,
    title: "Matter details updated",
    description: "Status: " + matter.status + "; suit number: " + (matter.suitNumber ?? "not recorded"),
  });
  await db.auditLog.create({
    data: {
      actorId: current.admin.id,
      action: "MATTER_UPDATED",
      entityType: "Matter",
      entityId: matterId,
      matterId,
      metadata: { status: matter.status, suitNumber: matter.suitNumber },
    },
  });
  revalidatePath("/admin/legal-operations/matters/" + matterId);
  revalidatePath("/admin/legal-operations/matters");
  revalidatePath("/admin");
  redirect("/admin/legal-operations/matters/" + matterId);
}

function safeReturnTo(raw: string, fallback: string): string {
  return raw.startsWith("/admin/") && !raw.startsWith("//") ? raw : fallback;
}

async function requireMatterRef(matterId: string) {
  const matter = await db.matter.findUnique({
    where: { id: matterId },
    select: { id: true, number: true, title: true, createdById: true, leadAdminId: true },
  });
  if (!matter) throw new Error("Matter not found.");
  return matter;
}

function revalidateLegalOperationalPaths() {
  revalidatePath("/admin");
  revalidatePath("/admin/legal-operations");
  revalidatePath("/admin/legal-operations/matters");
  revalidatePath("/admin/legal-operations/matters", "layout");
  revalidatePath("/admin/legal-operations/diary");
  revalidatePath("/admin/legal-operations/tasks");
}

async function assertStaffAssignable(matterId: string, assignedStaffId: string) {
  const staff = await db.legalStaff.findFirst({
    where: { id: assignedStaffId, status: "ACTIVE" },
    select: { id: true, adminUserId: true },
  });
  if (!staff?.adminUserId) throw new Error("The selected staff member must have a linked account.");
  if (matterId) await requireMatterMember(matterId, staff.adminUserId);
}

export async function deleteLegalMatter(data: FormData) {
  const current = await requireLegalPermission("MATTER_MANAGE");
  const matterId = value(data, "matterId");
  if (!matterId) throw new Error("A matter is required.");
  const matter = await requireMatterRef(matterId);
  if (!canDeleteMatterRecord(toLegalActor(current), matter)) redirect("/admin/unauthorized");

  const counts = await db.$transaction(async (tx) => {
    const [events, acts, docs] = await Promise.all([
      tx.calendar_events.findMany({ where: { matterId }, select: { id: true } }),
      tx.activities.findMany({ where: { matterId }, select: { id: true } }),
      tx.documents.findMany({ where: { matterId }, select: { id: true } }),
    ]);
    await tx.calendar_events.deleteMany({ where: { matterId } });
    await tx.activities.deleteMany({ where: { matterId } });
    await tx.documents.deleteMany({ where: { matterId } });

    const commentFilters: Prisma.commentsWhereInput[] = [
      { targetType: "MATTER", targetId: matterId },
    ];
    if (events.length) {
      commentFilters.push({ targetType: "EVENT", targetId: { in: events.map((row) => row.id) } });
    }
    if (acts.length) {
      commentFilters.push({ targetType: "TASK", targetId: { in: acts.map((row) => row.id) } });
    }
    if (docs.length) {
      commentFilters.push({ targetType: "DOCUMENT", targetId: { in: docs.map((row) => row.id) } });
    }
    await tx.comments.deleteMany({ where: { OR: commentFilters } });
    await tx.matterParty.deleteMany({ where: { matterId } });
    await tx.matter_counsel.deleteMany({ where: { matterId } });
    await tx.matter_members.deleteMany({ where: { matterId } });
    await tx.matter.delete({ where: { id: matterId } });
    return { events: events.length, activities: acts.length, documents: docs.length };
  });

  await db.auditLog.create({
    data: {
      actorId: current.admin.id,
      action: "MATTER_DELETED",
      entityType: "Matter",
      entityId: matter.id,
      matterId: matter.id,
      metadata: {
        number: matter.number,
        title: matter.title,
        deletedByRole: current.admin.role,
        ...counts,
      },
    },
  });
  revalidateLegalOperationalPaths();
  redirect("/admin/legal-operations/matters?deleted=" + encodeURIComponent(matter.number));
}

export async function updateDiaryEvent(data: FormData) {
  const current = await requireLegalPermission("DIARY_MANAGE");
  const id = value(data, "eventId");
  if (!id) throw new Error("A diary event is required.");
  const existing = await db.calendar_events.findUnique({
    where: { id },
    select: {
      id: true,
      title: true,
      adminUserId: true,
      matterId: true,
      status: true,
      externalEventId: true,
      matter: { select: { id: true, createdById: true, leadAdminId: true } },
    },
  });
  if (!existing) throw new Error("Diary event not found.");

  const hasDiaryAccessToMatter = existing.matterId
    ? await canAccessMatterInScope(current, "DIARY_MANAGE", existing.matterId, MatterMemberRole.WRITE)
    : false;
  const eventRef = {
    id: existing.id,
    adminUserId: existing.adminUserId,
    matterId: existing.matterId,
    matter: existing.matter,
  };
  if (!canEditDiaryEventRecord(toLegalActor(current), eventRef, { hasDiaryAccessToMatter })) {
    redirect("/admin/unauthorized");
  }

  const title = value(data, "title");
  const eventType = enumValue(Object.values(DiaryEventType), value(data, "eventType"));
  const startsAt = parseLocalDateTime(value(data, "startsAt"));
  const endsAt = parseLocalDateTime(value(data, "endsAt"));
  if (!title || !eventType || !startsAt || (endsAt && endsAt <= startsAt)) {
    throw new Error("Provide a title, event type and valid event dates.");
  }
  const rawReminder = value(data, "reminderAt");
  const reminderAt = parseLocalDateTime(rawReminder);
  if (rawReminder && !reminderAt) throw new Error("Provide a valid reminder date and time.");
  const status = enumValue(Object.values(DiaryEventStatus), value(data, "status")) ?? existing.status;

  const matterId = value(data, "matterId");
  if (matterId) await requireLegalPermission("DIARY_MANAGE", { matterId });
  else if (!isFirmWideLegalRole(current)) {
    throw new Error("A diary event must be linked to a matter assigned to you.");
  }

  const assignedStaffId = value(data, "assignedStaffId");
  if (assignedStaffId) await assertStaffAssignable(matterId, assignedStaffId);

  const courtId = value(data, "courtId") || null;
  const judgeId = value(data, "judgeId") || null;
  if (courtId && !(await db.court.findUnique({ where: { id: courtId }, select: { id: true } }))) {
    throw new Error("The selected court was not found.");
  }
  if (judgeId && !(await db.judge.findUnique({ where: { id: judgeId }, select: { id: true } }))) {
    throw new Error("The selected judge was not found.");
  }

  const event = await db.calendar_events.update({
    where: { id },
    data: {
      title,
      eventType,
      status,
      startAt: startsAt,
      endAt: endsAt,
      allDay: value(data, "allDay") === "on",
      reminderAt,
      description: value(data, "description") || null,
      location: value(data, "location") || null,
      courtroom: value(data, "courtroom") || null,
      matterId: matterId || null,
      courtId,
      judgeId,
      assignedStaffId: assignedStaffId || null,
      externalEventId:
        matterId !== existing.matterId && existing.externalEventId === MATTER_DIARY_SYNC_TAG
          ? null
          : existing.externalEventId,
    },
  });

  if (event.matterId) {
    await recordMatterActivity({
      matterId: event.matterId,
      actorId: current.admin.id,
      title: "Diary event updated: " + event.title,
      description: eventType + " on " + startsAt.toISOString() + " (" + status + ")",
    });
  }
  if (existing.matterId && existing.matterId !== event.matterId) {
    await recordMatterActivity({
      matterId: existing.matterId,
      actorId: current.admin.id,
      title: "Diary event unlinked or moved: " + existing.title,
      description: event.matterId ? "Moved to another matter" : "Changed to a general firm event",
    });
  }
  await db.auditLog.create({
    data: {
      actorId: current.admin.id,
      action: "DIARY_EVENT_UPDATED",
      entityType: "CalendarEvent",
      entityId: event.id,
      matterId: event.matterId,
      metadata: { previousMatterId: existing.matterId, startAt: startsAt.toISOString(), status },
    },
  });
  revalidateLegalOperationalPaths();
  if (existing.matterId) revalidatePath("/admin/legal-operations/matters/" + existing.matterId);
  if (event.matterId) revalidatePath("/admin/legal-operations/matters/" + event.matterId);
  redirect(safeReturnTo(value(data, "returnTo"), "/admin/legal-operations/diary"));
}

export async function deleteDiaryEvent(data: FormData) {
  const current = await requireLegalPermission("DIARY_MANAGE");
  const id = value(data, "eventId");
  if (!id) throw new Error("A diary event is required.");
  const existing = await db.calendar_events.findUnique({
    where: { id },
    select: {
      id: true,
      title: true,
      startAt: true,
      adminUserId: true,
      matterId: true,
      matter: { select: { id: true, createdById: true, leadAdminId: true } },
    },
  });
  if (!existing) throw new Error("Diary event not found.");

  const hasDiaryAccessToMatter = existing.matterId
    ? await canAccessMatterInScope(current, "DIARY_MANAGE", existing.matterId, MatterMemberRole.WRITE)
    : false;
  const eventRef = {
    id: existing.id,
    adminUserId: existing.adminUserId,
    matterId: existing.matterId,
    matter: existing.matter,
  };
  if (!canDeleteDiaryEventRecord(toLegalActor(current), eventRef, { hasDiaryAccessToMatter })) {
    redirect("/admin/unauthorized");
  }

  await db.$transaction(async (tx) => {
    await tx.comments.deleteMany({ where: { targetType: "EVENT", targetId: id } });
    await tx.calendar_events.delete({ where: { id } });
  });

  if (existing.matterId) {
    await recordMatterActivity({
      matterId: existing.matterId,
      actorId: current.admin.id,
      title: "Diary event removed: " + existing.title,
      description: "Scheduled for " + existing.startAt.toISOString(),
    });
  }
  await db.auditLog.create({
    data: {
      actorId: current.admin.id,
      action: "DIARY_EVENT_DELETED",
      entityType: "CalendarEvent",
      entityId: id,
      matterId: existing.matterId,
      metadata: { title: existing.title, startAt: existing.startAt.toISOString() },
    },
  });
  revalidateLegalOperationalPaths();
  if (existing.matterId) revalidatePath("/admin/legal-operations/matters/" + existing.matterId);
  redirect(safeReturnTo(value(data, "returnTo"), "/admin/legal-operations/diary"));
}

export async function deleteMatterTask(data: FormData) {
  const current = await requireLegalPermission("TASK_MANAGE");
  const id = value(data, "taskId");
  if (!id) throw new Error("A task is required.");
  const task = await db.activities.findFirst({
    where: { id, kind: "TASK" },
    select: {
      id: true,
      title: true,
      matterId: true,
      createdById: true,
      assigneeId: true,
      matter: { select: { id: true, createdById: true, leadAdminId: true } },
    },
  });
  if (!task) throw new Error("Task not found.");

  const hasWriteAccessToMatter = task.matterId
    ? await canAccessMatterInScope(current, "TASK_MANAGE", task.matterId, MatterMemberRole.WRITE)
    : false;
  const taskRef = {
    id: task.id,
    createdById: task.createdById,
    assigneeId: task.assigneeId,
    matterId: task.matterId,
    matter: task.matter,
  };
  if (!canDeleteTaskRecord(toLegalActor(current), taskRef, { hasWriteAccessToMatter })) {
    redirect("/admin/unauthorized");
  }

  await db.$transaction(async (tx) => {
    await tx.comments.deleteMany({ where: { targetType: "TASK", targetId: id } });
    await tx.activities.delete({ where: { id: task.id } });
  });
  await db.auditLog.create({
    data: {
      actorId: current.admin.id,
      action: "MATTER_TASK_DELETED",
      entityType: "Activity",
      entityId: task.id,
      matterId: task.matterId,
      metadata: { title: task.title },
    },
  });
  revalidatePath("/admin/legal-operations/tasks");
  if (task.matterId) revalidatePath("/admin/legal-operations/matters/" + task.matterId);
  revalidatePath("/admin");
  redirect(safeReturnTo(value(data, "returnTo"), "/admin/legal-operations/tasks"));
}

export async function deleteMatterDocument(data: FormData) {
  const current = await requireLegalPermission("DOCUMENT_MANAGE");
  const id = value(data, "documentId");
  if (!id) throw new Error("A document is required.");
  const document = await db.documents.findUnique({
    where: { id },
    select: {
      id: true,
      title: true,
      matterId: true,
      uploadedById: true,
      matter: { select: { id: true, createdById: true, leadAdminId: true } },
    },
  });
  if (!document) throw new Error("Document not found.");

  const hasDocumentAccessToMatter = document.matterId
    ? await canAccessMatterInScope(current, "DOCUMENT_MANAGE", document.matterId, MatterMemberRole.WRITE)
    : false;
  if (
    !canDeleteDocumentRecord(
      toLegalActor(current),
      { uploadedById: document.uploadedById, matter: document.matter },
      { hasDocumentAccessToMatter },
    )
  ) {
    redirect("/admin/unauthorized");
  }

  await db.$transaction(async (tx) => {
    await tx.comments.deleteMany({ where: { targetType: "DOCUMENT", targetId: id } });
    await tx.documents.delete({ where: { id } });
  });
  if (document.matterId) {
    await recordMatterActivity({
      matterId: document.matterId,
      actorId: current.admin.id,
      title: "Document removed from matter: " + document.title,
    });
  }
  await db.auditLog.create({
    data: {
      actorId: current.admin.id,
      action: "MATTER_DOCUMENT_REMOVED",
      entityType: "Document",
      entityId: id,
      matterId: document.matterId,
      metadata: { title: document.title },
    },
  });
  if (document.matterId) revalidatePath("/admin/legal-operations/matters/" + document.matterId);
  revalidatePath("/admin/legal-operations/matters");
  revalidatePath("/admin");
  redirect(
    safeReturnTo(
      value(data, "returnTo"),
      document.matterId ? "/admin/legal-operations/matters/" + document.matterId : "/admin/legal-operations/matters",
    ),
  );
}

export async function updateLegalClient(data: FormData) {
  const current = await requireLegalPermission("CLIENT_MANAGE");
  if (!canEditClientRecord(toLegalActor(current))) redirect("/admin/unauthorized");
  const id = value(data, "clientId");
  const name = value(data, "name");
  const type = enumValue(Object.values(ClientType), value(data, "type"));
  if (!id || !name || !type) throw new Error("Provide a client name and type.");
  const client = await db.client.update({
    where: { id },
    data: {
      name,
      type,
      contactPerson: value(data, "contactPerson") || null,
      email: value(data, "email") || null,
      phone: value(data, "phone") || null,
      address: value(data, "address") || null,
      notes: value(data, "notes") || null,
    },
  });
  await db.auditLog.create({
    data: {
      actorId: current.admin.id,
      action: "CLIENT_UPDATED",
      entityType: "Client",
      entityId: client.id,
      metadata: { type: client.type },
    },
  });
  revalidatePath("/admin/legal-operations/clients");
  revalidatePath("/admin/legal-operations/matters", "layout");
  revalidatePath("/admin");
  redirect(safeReturnTo(value(data, "returnTo"), "/admin/legal-operations/clients"));
}

export async function deleteLegalClient(data: FormData) {
  const current = await requireLegalPermission("CLIENT_MANAGE");
  const id = value(data, "clientId");
  if (!id) throw new Error("A client is required.");
  const client = await db.client.findUnique({
    where: { id },
    select: { id: true, name: true, createdById: true, _count: { select: { matters: true } } },
  });
  if (!client) throw new Error("Client not found.");
  if (!canDeleteClientRecord(toLegalActor(current), client)) redirect("/admin/unauthorized");
  if (client._count.matters > 0) {
    redirect("/admin/legal-operations/clients?error=has_matters");
  }

  await db.client.delete({ where: { id } });
  await db.auditLog.create({
    data: {
      actorId: current.admin.id,
      action: "CLIENT_DELETED",
      entityType: "Client",
      entityId: id,
      metadata: { name: client.name },
    },
  });
  revalidatePath("/admin/legal-operations/clients");
  revalidatePath("/admin");
  redirect("/admin/legal-operations/clients?deleted=1");
}

export async function updateCourt(data: FormData) {
  const current = await requireLegalPermission("COURT_MANAGE");
  if (!canEditCourtOrJudgeRecord(toLegalActor(current))) redirect("/admin/unauthorized");
  const id = value(data, "courtId");
  const name = value(data, "name");
  if (!id || !name) throw new Error("Court name is required.");
  const court = await db.court.update({
    where: { id },
    data: {
      name,
      level: value(data, "level") || null,
      location: value(data, "location") || null,
      jurisdiction: value(data, "jurisdiction") || null,
      notes: value(data, "notes") || null,
    },
  });
  await db.auditLog.create({
    data: { actorId: current.admin.id, action: "COURT_UPDATED", entityType: "Court", entityId: court.id },
  });
  revalidatePath("/admin/legal-operations/courts");
  revalidatePath("/admin/legal-operations/matters", "layout");
  revalidatePath("/admin/legal-operations/diary");
  revalidatePath("/admin");
  redirect("/admin/legal-operations/courts");
}

export async function deleteCourt(data: FormData) {
  const current = await requireLegalPermission("COURT_MANAGE");
  if (!canDeleteCourtOrJudgeRecord(toLegalActor(current))) redirect("/admin/unauthorized");
  const id = value(data, "courtId");
  if (!id) throw new Error("A court is required.");
  const court = await db.court.findUnique({ where: { id }, select: { id: true, name: true } });
  if (!court) throw new Error("Court not found.");
  await db.court.delete({ where: { id } });
  await db.auditLog.create({
    data: {
      actorId: current.admin.id,
      action: "COURT_DELETED",
      entityType: "Court",
      entityId: id,
      metadata: { name: court.name },
    },
  });
  revalidatePath("/admin/legal-operations/courts");
  revalidatePath("/admin/legal-operations/matters", "layout");
  revalidatePath("/admin/legal-operations/diary");
  revalidatePath("/admin");
  redirect("/admin/legal-operations/courts?deleted=1");
}

export async function updateJudge(data: FormData) {
  const current = await requireLegalPermission("COURT_MANAGE");
  if (!canEditCourtOrJudgeRecord(toLegalActor(current))) redirect("/admin/unauthorized");
  const id = value(data, "judgeId");
  const name = value(data, "name");
  if (!id || !name) throw new Error("Judge name is required.");
  const courtId = value(data, "courtId") || null;
  if (courtId && !(await db.court.findUnique({ where: { id: courtId }, select: { id: true } }))) {
    throw new Error("The selected court was not found.");
  }
  const judge = await db.judge.update({
    where: { id },
    data: {
      name,
      courtId,
      notes: value(data, "notes") || null,
    },
  });
  await db.auditLog.create({
    data: { actorId: current.admin.id, action: "JUDGE_UPDATED", entityType: "Judge", entityId: judge.id },
  });
  revalidatePath("/admin/legal-operations/courts");
  revalidatePath("/admin/legal-operations/matters", "layout");
  revalidatePath("/admin/legal-operations/diary");
  revalidatePath("/admin");
  redirect("/admin/legal-operations/courts");
}

export async function deleteJudge(data: FormData) {
  const current = await requireLegalPermission("COURT_MANAGE");
  if (!canDeleteCourtOrJudgeRecord(toLegalActor(current))) redirect("/admin/unauthorized");
  const id = value(data, "judgeId");
  if (!id) throw new Error("A judge is required.");
  const judge = await db.judge.findUnique({ where: { id }, select: { id: true, name: true } });
  if (!judge) throw new Error("Judge not found.");
  await db.judge.delete({ where: { id } });
  await db.auditLog.create({
    data: {
      actorId: current.admin.id,
      action: "JUDGE_DELETED",
      entityType: "Judge",
      entityId: id,
      metadata: { name: judge.name },
    },
  });
  revalidatePath("/admin/legal-operations/courts");
  revalidatePath("/admin/legal-operations/matters", "layout");
  revalidatePath("/admin/legal-operations/diary");
  revalidatePath("/admin");
  redirect("/admin/legal-operations/courts?deleted=1");
}

export async function updateLegalStaff(data: FormData) {
  const current = await requireLegalPermission("LEGAL_STAFF_MANAGE");
  if (!canEditStaffRecord(toLegalActor(current))) redirect("/admin/unauthorized");
  const id = value(data, "staffId");
  const firstName = value(data, "firstName");
  const lastName = value(data, "lastName");
  const jobTitle = value(data, "jobTitle");
  const role = enumValue(Object.values(LegalStaffRole), value(data, "role"));
  const status = enumValue(Object.values(StaffStatus), value(data, "status")) ?? StaffStatus.ACTIVE;
  if (!id || !firstName || !lastName || !jobTitle || !role) {
    throw new Error("Complete the required staff fields.");
  }
  const staff = await db.legalStaff.update({
    where: { id },
    data: {
      firstName,
      lastName,
      jobTitle,
      role,
      status,
      otherNames: value(data, "otherNames") || null,
      staffCode: value(data, "staffCode") || null,
      workEmail: value(data, "workEmail") || null,
      workPhone: value(data, "workPhone") || null,
      officeLocation: value(data, "officeLocation") || null,
      notes: value(data, "notes") || null,
    },
  });
  await db.auditLog.create({
    data: {
      actorId: current.admin.id,
      action: "LEGAL_STAFF_UPDATED",
      entityType: "LegalStaff",
      entityId: staff.id,
      metadata: { role: staff.role, status: staff.status },
    },
  });
  revalidateLegalOperationalPaths();
  revalidatePath("/admin/legal-operations/staff");
  redirect("/admin/legal-operations/staff");
}

export async function deleteLegalStaff(data: FormData) {
  const current = await requireLegalPermission("LEGAL_STAFF_MANAGE");
  if (!canDeleteStaffRecord(toLegalActor(current))) redirect("/admin/unauthorized");
  const id = value(data, "staffId");
  if (!id) throw new Error("A staff record is required.");
  if (current.legalStaff?.id === id) {
    redirect("/admin/legal-operations/staff?error=self_delete");
  }
  const staff = await db.legalStaff.findUnique({
    where: { id },
    select: { id: true, firstName: true, lastName: true, role: true },
  });
  if (!staff) throw new Error("Staff record not found.");
  await db.legalStaff.delete({ where: { id } });
  await db.auditLog.create({
    data: {
      actorId: current.admin.id,
      action: "LEGAL_STAFF_DELETED",
      entityType: "LegalStaff",
      entityId: id,
      metadata: { name: staff.firstName + " " + staff.lastName, role: staff.role },
    },
  });
  revalidateLegalOperationalPaths();
  revalidatePath("/admin/legal-operations/staff");
  redirect("/admin/legal-operations/staff?deleted=1");
}
