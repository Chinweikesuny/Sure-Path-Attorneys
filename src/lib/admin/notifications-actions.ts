"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { assertAdmin } from "@/lib/auth/session";
import { describeRequest, logAudit } from "@/lib/auth/audit";
import {
  markNotificationRead as markNotificationReadService,
  dismissNotification as dismissNotificationService,
} from "@/lib/notifications/service";

/**
 * Admin notification state mutations (Phase 19).
 *
 * Both actions run server-side and re-resolve the administrator — the client
 * is never trusted with an id to mutate another administrator's row: ownership
 * is enforced inside the service query (toAdminId AND id). Only admin-driven
 * state changes write an audit event; automatic notification creation is
 * deliberately unaudited.
 */

export type NotificationActionState = {
  ok?: boolean;
  error?: string;
};

function nonEmpty(formData: FormData, key: string): string {
  return (formData.get(key)?.toString() ?? "").trim();
}

async function requestContext() {
  const requestHeaders = await headers();
  return describeRequest(requestHeaders);
}

/** Mark one of MY notifications as read. Idempotent when already read. */
export async function adminMarkNotificationRead(
  formData: FormData,
): Promise<NotificationActionState> {
  const current = await assertAdmin();
  if (!current) return { error: "Not signed in as an administrator." };

  const id = nonEmpty(formData, "id");
  const result = await markNotificationReadService(current.admin.id, id);
  if (!result.ok) return { error: result.error };

  const { ipAddress, userAgent } = await requestContext();
  await logAudit({
    actorId: current.admin.id,
    action: "NOTIFICATION_READ",
    entityType: "AdminNotification",
    entityId: id,
    ipAddress,
    userAgent,
    metadata: { type: nonEmpty(formData, "type") || undefined },
  });

  revalidatePath("/admin/notifications");
  return { ok: true };
}

/** Dismiss one of MY notifications (removes it from the active feed). */
export async function adminDismissNotification(
  formData: FormData,
): Promise<NotificationActionState> {
  const current = await assertAdmin();
  if (!current) return { error: "Not signed in as an administrator." };

  const id = nonEmpty(formData, "id");
  const result = await dismissNotificationService(current.admin.id, id);
  if (!result.ok) return { error: result.error };

  const { ipAddress, userAgent } = await requestContext();
  await logAudit({
    actorId: current.admin.id,
    action: "NOTIFICATION_DISMISSED",
    entityType: "AdminNotification",
    entityId: id,
    ipAddress,
    userAgent,
    metadata: { type: nonEmpty(formData, "type") || undefined },
  });

  revalidatePath("/admin/notifications");
  return { ok: true };
}