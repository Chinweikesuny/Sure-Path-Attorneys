"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { LegalStaffRole, MatterType, DiaryEventType, TaskPriority, MatterPartyRole, MatterStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { requireLegalPermission, isFirmWideLegalRole } from "@/lib/auth/legal-access";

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

function value(data: FormData, key: string) {
  const item = data.get(key);
  return typeof item === "string" ? item.trim() : "";
}

export async function createLegalStaff(data: FormData) {
  const current = await requireLegalPermission("LEGAL_STAFF_MANAGE");
  const firstName = value(data, "firstName");
  const lastName = value(data, "lastName");
  const jobTitle = value(data, "jobTitle");
  const role = value(data, "role");
  if (!firstName || !lastName || !jobTitle || !Object.values(LegalStaffRole).includes(role as LegalStaffRole)) {
    throw new Error("Complete the required staff fields.");
  }
  const staff = await db.legalStaff.create({
    data: {
      firstName, lastName, jobTitle, role: role as LegalStaffRole,
      otherNames: value(data, "otherNames") || null,
      staffCode: value(data, "staffCode") || null,
      workEmail: value(data, "workEmail") || null,
      workPhone: value(data, "workPhone") || null,
      officeLocation: value(data, "officeLocation") || null,
      status: "ACTIVE",
    },
  });
  await db.auditLog.create({ data: { actorId: current.admin.id, action: "LEGAL_STAFF_CREATED", entityType: "LegalStaff", entityId: staff.id } });
  revalidatePath("/admin/legal-operations");
  revalidatePath("/admin/legal-operations/staff");
  redirect("/admin/legal-operations/staff");
}


export async function linkLegalStaffAccount(data: FormData) {
  const current = await requireLegalPermission("LEGAL_STAFF_MANAGE");
  const staffId = value(data, "staffId");
  const adminUserId = value(data, "adminUserId");
  if (!staffId) throw new Error("Select a staff record.");

  const staff = await db.legalStaff.findUnique({ where: { id: staffId }, select: { id: true, workEmail: true } });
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
  if (!name) throw new Error("Client name is required.");
  const client = await db.client.create({
    data: {
      name,
      clientType: value(data, "clientType") || "INDIVIDUAL",
      clientCode: value(data, "clientCode") || null,
      organisation: value(data, "organisation") || null,
      email: value(data, "email") || null,
      phone: value(data, "phone") || null,
      alternatePhone: value(data, "alternatePhone") || null,
      address: value(data, "address") || null,
      contactPerson: value(data, "contactPerson") || null,
      notes: value(data, "notes") || null,
    },
  });
  await db.auditLog.create({ data: { actorId: current.admin.id, action: "CLIENT_CREATED", entityType: "Client", entityId: client.id } });
  revalidatePath("/admin/legal-operations");
  revalidatePath("/admin/legal-operations/clients");
  redirect("/admin/legal-operations/clients");
}

export async function createLegalMatter(data: FormData) {
  const current = await requireLegalPermission("MATTER_MANAGE");
  const referenceNumber = value(data, "referenceNumber");
  const title = value(data, "title");
  const matterType = value(data, "matterType");
  if (!referenceNumber || !title || !Object.values(MatterType).includes(matterType as MatterType)) {
    throw new Error("Complete the required matter fields.");
  }
  const clientId = value(data, "clientId");
  const courtId = value(data, "courtId");
  const filingDate = parseDateOnly(value(data, "filingDate"));
  const limitationDate = parseDateOnly(value(data, "limitationDate"));
  const matter = await db.matter.create({
    data: {
      referenceNumber, title, matterType: matterType as MatterType,
      description: value(data, "description") || null,
      areaOfLaw: value(data, "areaOfLaw") || null,
      suitNumber: value(data, "suitNumber") || null,
      filingDate,
      limitationDate,
      opposingPartySummary: value(data, "opposingPartySummary") || null,
      opposingCounsel: value(data, "opposingCounsel") || null,
      client: clientId ? { connect: { id: clientId } } : undefined,
      court: courtId ? { connect: { id: courtId } } : undefined,
      createdBy: { connect: { id: current.admin.id } },
      status: "INTAKE",
    },
  });
  await db.matterActivity.create({ data: { matterId: matter.id, authorId: current.admin.id, activityType: "MATTER_CREATED", summary: "Matter registered: " + matter.title, details: matter.referenceNumber }});
  await db.auditLog.create({ data: { actorId: current.admin.id, action: "MATTER_CREATED", entityType: "Matter", entityId: matter.id, metadata: { referenceNumber: matter.referenceNumber, matterType: matter.matterType } } });
  revalidatePath("/admin/legal-operations");
  revalidatePath("/admin/legal-operations/matters");
  redirect("/admin/legal-operations/matters");
}

export async function createCourt(data: FormData) {
  const current = await requireLegalPermission("COURT_MANAGE");
  const name = value(data, "name");
  if (!name) throw new Error("Court name is required.");
  const court = await db.court.create({ data: {
    name, level: value(data, "level") || null, division: value(data, "division") || null,
    city: value(data, "city") || null, state: value(data, "state") || null,
    address: value(data, "address") || null, registryPhone: value(data, "registryPhone") || null,
    registryEmail: value(data, "registryEmail") || null,
  }});
  await db.auditLog.create({ data: { actorId: current.admin.id, action: "COURT_CREATED", entityType: "Court", entityId: court.id }});
  revalidatePath("/admin/legal-operations/courts");
  redirect("/admin/legal-operations/courts");
}

export async function createJudge(data: FormData) {
  const current = await requireLegalPermission("COURT_MANAGE");
  const fullName = value(data, "fullName");
  if (!fullName) throw new Error("Judge name is required.");
  const courtId = value(data, "courtId");
  const judge = await db.judge.create({ data: {
    fullName, title: value(data, "title") || null,
    court: courtId ? { connect: { id: courtId } } : undefined,
    notes: value(data, "notes") || null,
  }});
  await db.auditLog.create({ data: { actorId: current.admin.id, action: "JUDGE_CREATED", entityType: "Judge", entityId: judge.id }});
  revalidatePath("/admin/legal-operations/courts");
  redirect("/admin/legal-operations/courts");
}

export async function createDiaryEvent(data: FormData) {
  const current = await requireLegalPermission("DIARY_MANAGE");
  const title = value(data, "title");
  const eventType = value(data, "eventType");
  const startsAt = parseLocalDateTime(value(data, "startsAt"));
  if (!title || !Object.values(DiaryEventType).includes(eventType as DiaryEventType) || !startsAt) {
    throw new Error("Provide a title, event type and valid start date/time.");
  }
  const endsRaw = value(data, "endsAt");
  const reminderRaw = value(data, "reminderAt");
  const matterId = value(data, "matterId");
  if (matterId) await requireLegalPermission("DIARY_MANAGE", { matterId });
  else if (!isFirmWideLegalRole(current)) throw new Error("A diary event must be linked to a matter assigned to you.");
  const courtId = value(data, "courtId");
  const judgeId = value(data, "judgeId");
  const assignedStaffId = value(data, "assignedStaffId");
  if (matterId && assignedStaffId) {
    const assignment = await db.matterAssignment.findUnique({ where: { matterId_staffId: { matterId, staffId: assignedStaffId } }, select: { id: true } });
    if (!assignment) throw new Error("The selected staff member must be assigned to this matter.");
  }
  const event = await db.diaryEvent.create({ data: {
    title, eventType: eventType as DiaryEventType, startsAt,
    endsAt: parseLocalDateTime(endsRaw),
    reminderAt: parseLocalDateTime(reminderRaw),
    description: value(data, "description") || null,
    location: value(data, "location") || null,
    courtroom: value(data, "courtroom") || null,
    matter: matterId ? { connect: { id: matterId } } : undefined,
    court: courtId ? { connect: { id: courtId } } : undefined,
    judge: judgeId ? { connect: { id: judgeId } } : undefined,
    assignedStaff: assignedStaffId ? { connect: { id: assignedStaffId } } : undefined,
    createdBy: { connect: { id: current.admin.id }},
  }});
  if (event.matterId) await db.matterActivity.create({ data: { matterId: event.matterId, authorId: current.admin.id, activityType: "DIARY_EVENT_CREATED", summary: "Diary event created: " + title, details: event.startsAt.toISOString() }});
  await db.auditLog.create({ data: { actorId: current.admin.id, action: "DIARY_EVENT_CREATED", entityType: "DiaryEvent", entityId: event.id }});
  revalidatePath("/admin/legal-operations/diary");
  redirect("/admin/legal-operations/diary");
}

export async function createMatterTask(data: FormData) {
  const current = await requireLegalPermission("TASK_MANAGE");
  const title = value(data, "title");
  if (!title) throw new Error("Task title is required.");
  const dueRaw = value(data, "dueAt");
  const matterId = value(data, "matterId");
  if (matterId) await requireLegalPermission("TASK_MANAGE", { matterId });
  else if (!isFirmWideLegalRole(current)) throw new Error("A general firm task can only be created by a partner.");
  const assignedStaffId = value(data, "assignedStaffId");
  if (matterId && assignedStaffId) {
    const assignment = await db.matterAssignment.findUnique({ where: { matterId_staffId: { matterId, staffId: assignedStaffId } }, select: { id: true } });
    if (!assignment) throw new Error("The selected staff member must be assigned to this matter.");
  }
  const task = await db.matterTask.create({ data: {
    title, description: value(data, "description") || null,
    priority: Object.values(TaskPriority).includes(value(data, "priority") as TaskPriority) ? value(data, "priority") as TaskPriority : "NORMAL",
    dueAt: parseLocalDateTime(dueRaw),
    matter: matterId ? { connect: { id: matterId } } : undefined,
    assignedStaff: assignedStaffId ? { connect: { id: assignedStaffId } } : undefined,
    createdBy: { connect: { id: current.admin.id }},
  }});
  if (task.matterId) await db.matterActivity.create({ data: { matterId: task.matterId, authorId: current.admin.id, activityType: "TASK_CREATED", summary: "Task created: " + title, details: task.dueAt?.toISOString() ?? null }});
  await db.auditLog.create({ data: { actorId: current.admin.id, action: "MATTER_TASK_CREATED", entityType: "MatterTask", entityId: task.id }});
  revalidatePath("/admin/legal-operations/tasks");
  redirect("/admin/legal-operations/tasks");
}

export async function updateMatterTaskStatus(data: FormData) {
  const current = await requireLegalPermission("TASK_MANAGE");
  const id = value(data, "taskId");
  const status = value(data, "status");
  if (!id || !["TODO","IN_PROGRESS","BLOCKED","COMPLETED","CANCELLED"].includes(status)) throw new Error("Invalid task update.");
  const existingTask = await db.matterTask.findUnique({ where: { id }, select: { id: true, matterId: true, assignedStaffId: true } });
  if (!existingTask) throw new Error("Task not found.");
  const taskAccess = await requireLegalPermission("TASK_MANAGE", { matterId: existingTask.matterId ?? undefined });
  if (!existingTask.matterId && !isFirmWideLegalRole(taskAccess) && existingTask.assignedStaffId !== taskAccess.legalStaff?.id) {
    throw new Error("You may only update a general task assigned to you.");
  }
  const task = await db.matterTask.update({ where: { id }, data: { status: status as "TODO" | "IN_PROGRESS" | "BLOCKED" | "COMPLETED" | "CANCELLED", completedAt: status === "COMPLETED" ? new Date() : null }});
  if (task.matterId) await db.matterActivity.create({ data: { matterId: task.matterId, authorId: current.admin.id, activityType: "TASK_STATUS_CHANGED", summary: "Task status changed: " + task.title, details: status }});
  await db.auditLog.create({ data: { actorId: current.admin.id, action: "MATTER_TASK_STATUS_CHANGED", entityType: "MatterTask", entityId: task.id, metadata: { status }}});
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
  const activity = await db.matterActivity.create({ data: {
    matterId, authorId: current.admin.id, activityType: "NOTE",
    summary, details: details || null,
  }});
  await db.auditLog.create({ data: { actorId: current.admin.id, action: "MATTER_NOTE_ADDED", entityType: "MatterActivity", entityId: activity.id }});
  revalidatePath("/admin/legal-operations/matters/" + matterId);
  redirect("/admin/legal-operations/matters/" + matterId);
}

export async function assignMatterStaff(data: FormData) {
  const current = await requireLegalPermission("MATTER_MANAGE");
  const matterId = value(data, "matterId");
  const staffId = value(data, "staffId");
  const isLead = value(data, "isLead") === "on";
  if (!matterId || !staffId) throw new Error("Select a matter and staff member.");
  await requireLegalPermission("MATTER_MANAGE", { matterId });
  const staff = await db.legalStaff.findUnique({ where: { id: staffId }, select: { id: true, status: true } });
  if (!staff || staff.status !== "ACTIVE") throw new Error("Only active staff can be assigned to a matter.");
  await db.$transaction(async (tx) => {
    if (isLead) await tx.matterAssignment.updateMany({ where: { matterId }, data: { isLead: false } });
    await tx.matterAssignment.upsert({
      where: { matterId_staffId: { matterId, staffId } },
      create: { matterId, staffId, isLead },
      update: { isLead },
    });
    await tx.matterActivity.create({ data: { matterId, authorId: current.admin.id, activityType: "STAFF_ASSIGNED", summary: "Matter team updated", details: "Staff member assigned: " + staffId }});
  });
  await db.auditLog.create({ data: { actorId: current.admin.id, action: "MATTER_STAFF_ASSIGNED", entityType: "Matter", entityId: matterId, metadata: { staffId, isLead }}});
  revalidatePath("/admin/legal-operations/matters/" + matterId);
  revalidatePath("/admin/legal-operations/matters");
  redirect("/admin/legal-operations/matters/" + matterId);
}

export async function addMatterParty(data: FormData) {
  const current = await requireLegalPermission("MATTER_MANAGE");
  const matterId = value(data, "matterId");
  const name = value(data, "name");
  const role = value(data, "role");
  if (!matterId || !name || !Object.values(MatterPartyRole).includes(role as MatterPartyRole)) throw new Error("Provide the party name and role.");
  await requireLegalPermission("MATTER_MANAGE", { matterId });
  const party = await db.matterParty.create({ data: {
    matterId, name, role: role as MatterPartyRole,
    counselName: value(data, "counselName") || null,
    notes: value(data, "notes") || null,
  }});
  await db.matterActivity.create({ data: { matterId, authorId: current.admin.id, activityType: "PARTY_ADDED", summary: "Party added: " + name, details: role }});
  await db.auditLog.create({ data: { actorId: current.admin.id, action: "MATTER_PARTY_ADDED", entityType: "MatterParty", entityId: party.id }});
  revalidatePath("/admin/legal-operations/matters/" + matterId);
  redirect("/admin/legal-operations/matters/" + matterId);
}

export async function updateMatterRecord(data: FormData) {
  const current = await requireLegalPermission("MATTER_MANAGE");
  const matterId = value(data, "matterId");
  const title = value(data, "title");
  const status = value(data, "status");
  if (!matterId || !title || !Object.values(MatterStatus).includes(status as MatterStatus)) throw new Error("Complete the required matter fields.");
  await requireLegalPermission("MATTER_MANAGE", { matterId });
  const filingDate = parseDateOnly(value(data, "filingDate"));
  const limitationDate = parseDateOnly(value(data, "limitationDate"));
  const matter = await db.matter.update({ where: { id: matterId }, data: {
    title, status: status as MatterStatus,
    suitNumber: value(data, "suitNumber") || null,
    areaOfLaw: value(data, "areaOfLaw") || null,
    filingDate, limitationDate,
    dateConcluded: status === "CONCLUDED" ? new Date() : null,
    archivedAt: status === "ARCHIVED" ? new Date() : null,
  }});
  await db.matterActivity.create({ data: { matterId, authorId: current.admin.id, activityType: "MATTER_UPDATED", summary: "Matter details updated", details: "Status: " + matter.status + "; suit number: " + (matter.suitNumber ?? "not recorded") }});
  await db.auditLog.create({ data: { actorId: current.admin.id, action: "MATTER_UPDATED", entityType: "Matter", entityId: matterId, metadata: { status: matter.status, suitNumber: matter.suitNumber } }});
  revalidatePath("/admin/legal-operations/matters/" + matterId);
  revalidatePath("/admin/legal-operations/matters");
  redirect("/admin/legal-operations/matters/" + matterId);
}
