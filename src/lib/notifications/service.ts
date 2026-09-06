import { AdminNotificationType, Prisma, type AdminNotification } from "@prisma/client";
import { db } from "@/lib/db";
import { hasPermission, type Permission } from "@/lib/auth/rbac";
import {
  isAdminNotificationType,
  parseNotificationPayload,
  type AdminNotificationPayload,
} from "@/lib/notifications/types";

/**
 * Admin notification service (Phase 19).
 *
 * The single home for the persistent attention layer:
 *   - `createAdminNotifications` writes one row per recipient, deduplicated per
 *     (eventKey, recipient) so a retried primary operation never double-notifies.
 *   - Reader helpers are always scoped to an explicit `toAdminId`; nothing here
 *     ever returns another administrator's rows.
 *   - `markNotificationRead` / `dismissNotification` enforce ownership inside
 *     the query (`toAdminId` AND id), so a spoofed id cannot touch another
 *     administrator's notification.
 *
 * This module is imported only by server actions, server pages and server
 * components; it deliberately carries no `server-only` marker so the pure DB
 * helpers stay unit-testable through the existing node:test harness.
 */

export const NOTIFICATION_PAGE_SIZE = 50;

export type AdminNotificationListItem = {
  id: string;
  type: AdminNotificationType;
  entityType: string;
  entityId: string;
  payload: AdminNotificationPayload | null;
  readAt: Date | null;
  dismissedAt: Date | null;
  createdAt: Date;
};

export type CreateNotificationInput = {
  type: AdminNotificationType;
  entityType: string;
  entityId: string;
  toAdminIds: string[];
  payload: AdminNotificationPayload;
  /** Event anchor for idempotency (per recipient). Omit for one-shot events. */
  eventKey?: string;
};

function toListItem(row: AdminNotification): AdminNotificationListItem {
  return {
    id: row.id,
    type: row.type,
    entityType: row.entityType,
    entityId: row.entityId,
    payload: parseNotificationPayload(row),
    readAt: row.readAt,
    dismissedAt: row.dismissedAt,
    createdAt: row.createdAt,
  };
}

/**
 * Create notifications for the given recipients. Idempotency is enforced by the
 * database: rows are inserted with `ON CONFLICT DO NOTHING`, so a recipient who
 * already has a row for this (eventKey, recipient) is skipped in the same
 * statement — a retry of a partially-successful run never double-notifies, and
 * a skipped conflict can never abort the transaction. Returns the number of
 * rows actually created. Throws only on real persistence failures; callers
 * treat a throw as best-effort and log it — it never rolls back the
 * already-successful primary operation.
 */
export async function createAdminNotifications(
  input: CreateNotificationInput,
): Promise<number> {
  if (!isAdminNotificationType(input.type)) return 0;
  const recipients = [...new Set(input.toAdminIds.filter(Boolean))];
  if (recipients.length === 0) return 0;

  const result = await db.adminNotification.createMany({
    data: recipients.map((toAdminId) => ({
      toAdminId,
      type: input.type,
      entityType: input.entityType,
      entityId: input.entityId,
      payload: input.payload as Prisma.InputJsonValue,
      eventKey: input.eventKey ? `${input.eventKey}:${toAdminId}` : null,
    })),
    skipDuplicates: true,
  });
  return result.count;
}

export type AdminNotificationListFilter = {
  /** When true, only notifications that are neither read nor dismissed. */
  onlyUnread?: boolean;
  page?: number;
};

/** Paginated active feed for one administrator (dismissed rows are excluded). */
export async function listAdminNotifications(
  toAdminId: string,
  filter: AdminNotificationListFilter = {},
): Promise<{
  items: AdminNotificationListItem[];
  total: number;
  page: number;
  pageSize: number;
}> {
  const page = Math.max(1, filter.page ?? 1);
  const where: Prisma.AdminNotificationWhereInput = {
    toAdminId,
    dismissedAt: null,
  };
  if (filter.onlyUnread) {
    where.AND = [{ readAt: null }];
  }

  const [rows, total] = await Promise.all([
    db.adminNotification.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * NOTIFICATION_PAGE_SIZE,
      take: NOTIFICATION_PAGE_SIZE,
    }),
    db.adminNotification.count({ where }),
  ]);

  return {
    items: rows.map(toListItem),
    total,
    page,
    pageSize: NOTIFICATION_PAGE_SIZE,
  };
}

/** Unread count for the top-bar badge (read + dismissed both excluded). */
export async function countUnreadNotifications(toAdminId: string): Promise<number> {
  return db.adminNotification.count({
    where: { toAdminId, readAt: null, dismissedAt: null },
  });
}

export type NotificationStateResult = { ok: boolean; error?: string };

/**
 * Mark one notification read. Ownership is enforced in the WHERE clause; the
 * update is a no-op for an already-read or none/foreign notification, so a
 * stray repeat request is treated as success without touching other rows.
 */
export async function markNotificationRead(
  toAdminId: string,
  notificationId: string,
): Promise<NotificationStateResult> {
  if (!notificationId) return { ok: false, error: "Missing notification id." };
  const result = await db.adminNotification.updateMany({
    where: { id: notificationId, toAdminId, readAt: null, dismissedAt: null },
    data: { readAt: new Date() },
  });
  if (result.count === 0) {
    // Distinguish "already read" (fine) from "not yours / dismissed / absent".
    const exists = await db.adminNotification.findFirst({
      where: { id: notificationId, toAdminId },
      select: { id: true, readAt: true, dismissedAt: true },
    });
    if (!exists || exists.dismissedAt) {
      return { ok: false, error: "This notification could not be updated." };
    }
    return { ok: true };
  }
  return { ok: true };
}

/** Dismiss (remove from the active feed). Never touches the underlying record. */
export async function dismissNotification(
  toAdminId: string,
  notificationId: string,
): Promise<NotificationStateResult> {
  if (!notificationId) return { ok: false, error: "Missing notification id." };
  const result = await db.adminNotification.updateMany({
    where: { id: notificationId, toAdminId, dismissedAt: null },
    data: { dismissedAt: new Date() },
  });
  if (result.count === 0) {
    const exists = await db.adminNotification.findFirst({
      where: { id: notificationId, toAdminId },
      select: { id: true },
    });
    if (!exists) return { ok: false, error: "This notification could not be dismissed." };
    return { ok: true };
  }
  return { ok: true };
}

/**
 * ACTIVE administrators whose role grants `permission`. Used to derive the
 * recipient set for multi-recipient events (applications, report leads) from
 * the existing RBAC grants — no new permission is invented for notifications.
 */
export async function activeAdminIdsWithPermission(
  permission: Permission,
): Promise<string[]> {
  const admins = await db.adminUser.findMany({
    where: { status: "ACTIVE" },
    select: { id: true, role: true },
  });
  return admins
    .filter((admin) => hasPermission(admin.role, permission))
    .map((admin) => admin.id);
}