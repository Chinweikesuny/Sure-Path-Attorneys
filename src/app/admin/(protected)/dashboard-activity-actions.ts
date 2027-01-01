"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import {
  diaryScopeWhere,
  requireLegalPermission,
  taskScopeWhere,
} from "@/lib/auth/legal-access";

function formId(data: FormData, key: string): string {
  const value = data.get(key);
  return typeof value === "string" ? value.trim() : "";
}

export async function markDashboardTaskPerformed(data: FormData): Promise<void> {
  const id = formId(data, "taskId");
  if (!id) throw new Error("A task is required.");

  const access = await requireLegalPermission("TASK_MANAGE");
  const task = await db.activities.findFirst({
    where: { id, kind: "TASK", AND: [taskScopeWhere(access)] },
    select: { id: true, matterId: true, title: true },
  });
  if (!task) throw new Error("That task is no longer available.");

  const scopedAccess = await requireLegalPermission("TASK_MANAGE", {
    matterId: task.matterId ?? undefined,
  });
  await db.$transaction(async (tx) => {
    const updated = await tx.activities.updateMany({
      where: {
        id: task.id,
        kind: "TASK",
        status: { in: ["TODO", "IN_PROGRESS", "BLOCKED"] },
        AND: [taskScopeWhere(scopedAccess)],
      },
      data: { status: "COMPLETED", completedAt: new Date() },
    });
    if (updated.count !== 1) throw new Error("That task has already been completed or changed.");

    await tx.auditLog.create({
      data: {
        actorId: scopedAccess.admin.id,
        action: "MATTER_TASK_STATUS_CHANGED",
        entityType: "Activity",
        entityId: task.id,
        matterId: task.matterId,
        metadata: { status: "COMPLETED", source: "dashboard" },
      },
    });
  });

  revalidatePath("/admin");
  revalidatePath("/admin/analytics");
  if (task.matterId) revalidatePath("/admin/legal-operations/matters/" + task.matterId);
}

export async function markDashboardDiaryEventPerformed(data: FormData): Promise<void> {
  const id = formId(data, "eventId");
  if (!id) throw new Error("A diary event is required.");

  const access = await requireLegalPermission("DIARY_MANAGE");
  const event = await db.calendar_events.findFirst({
    where: { id, AND: [diaryScopeWhere(access)] },
    select: { id: true, matterId: true },
  });
  if (!event) throw new Error("That diary event is no longer available.");

  const scopedAccess = await requireLegalPermission("DIARY_MANAGE", {
    matterId: event.matterId ?? undefined,
  });
  await db.$transaction(async (tx) => {
    const updated = await tx.calendar_events.updateMany({
      where: {
        id: event.id,
        status: { in: ["SCHEDULED", "ADJOURNED"] },
        AND: [diaryScopeWhere(scopedAccess)],
      },
      data: { status: "COMPLETED" },
    });
    if (updated.count !== 1) throw new Error("That diary event has already been performed or changed.");

    await tx.auditLog.create({
      data: {
        actorId: scopedAccess.admin.id,
        action: "DIARY_EVENT_COMPLETED",
        entityType: "CalendarEvent",
        entityId: event.id,
        matterId: event.matterId,
      },
    });
  });

  revalidatePath("/admin");
  revalidatePath("/admin/analytics");
  if (event.matterId) revalidatePath("/admin/legal-operations/matters/" + event.matterId);
}
