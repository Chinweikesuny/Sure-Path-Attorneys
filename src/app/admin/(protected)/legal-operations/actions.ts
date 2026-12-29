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
  TaskStatus,
} from "@prisma/client";
import { db } from "@/lib/db";
import { isFirmWideLegalRole, requireLegalPermission } from "@/lib/auth/legal-access";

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
      role: "LEGAL_USER",
      status: "ACTIVE",
      legalStaffProfile: { is: { status: "ACTIVE" } },
    },
    select: { id: true },
  });
  if (!account) throw new Error("Select an active, linked Legal User account.");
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
    if (!account || account.role !== "LEGAL_USER" || !["ACTIVE", "INVITED"].includes(account.status)) {
      throw new Error("Only active or invited Legal User accounts may be linked.");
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
  redirect("/admin/legal-operations/clients");
}

export async function createLegalMatter(data: FormData) {
  const current = await requireLegalPermission("MATTER_MANAGE");
  const number = value(data, "number");
  const title = value(data, "title");
  const matterType = enumValue(Object.values(MatterType), value(data, "matterType"));
  const clientId = value(data, "clientId");
  if (!number || !title || !matterType || !clientId) {
    throw new Error("Provide a matter number, title, type and client.");
  }

  const matter = await db.matter.create({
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
      court: value(data, "courtId") ? { connect: { id: value(data, "courtId") } } : undefined,
      practiceArea: value(data, "practiceAreaId")
        ? { connect: { id: value(data, "practiceAreaId") } }
        : undefined,
      leadAdmin: { connect: { id: current.admin.id } },
      createdBy: { connect: { id: current.admin.id } },
      status: MatterStatus.OPEN,
    },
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
  revalidatePath("/admin/legal-operations/matters");
  redirect("/admin/legal-operations/matters");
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
  redirect("/admin/legal-operations/diary");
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
  redirect("/admin/legal-operations/tasks");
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
  redirect("/admin/legal-operations/matters/" + matterId);
}

export async function assignMatterStaff(data: FormData) {
  const current = await requireLegalPermission("MATTER_MANAGE");
  const matterId = value(data, "matterId");
  const adminUserId = value(data, "adminUserId");
  const role = enumValue(Object.values(MatterMemberRole), value(data, "role"));
  if (!matterId || !adminUserId || !role) throw new Error("Select a matter, staff member and access level.");
  await requireLegalPermission("MATTER_MANAGE", {
    matterId,
    minimumMatterRole: MatterMemberRole.MANAGE,
  });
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
  redirect("/admin/legal-operations/matters/" + matterId);
}

export async function addMatterParty(data: FormData) {
  const current = await requireLegalPermission("MATTER_MANAGE");
  const matterId = value(data, "matterId");
  const name = value(data, "name");
  const type = enumValue(Object.values(ClientType), value(data, "type")) ?? ClientType.INDIVIDUAL;
  const side = enumValue(Object.values(PartySide), value(data, "side"));
  if (!matterId || !name || !side) throw new Error("Provide the party name and side.");
  await requireLegalPermission("MATTER_MANAGE", { matterId });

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
  await requireLegalPermission("MATTER_MANAGE", { matterId });
  const existingMatter = await db.matter.findUnique({
    where: { id: matterId },
    select: { closedAt: true },
  });
  if (!existingMatter) throw new Error("Matter not found.");

  const matter = await db.matter.update({
    where: { id: matterId },
    data: {
      title,
      status,
      matterType,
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
  redirect("/admin/legal-operations/matters/" + matterId);
}
