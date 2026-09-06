"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type { AdminNotificationListItem } from "@/lib/notifications/service";
import {
  adminDismissNotification,
  adminMarkNotificationRead,
  type NotificationActionState,
} from "@/lib/admin/notifications-actions";
import {
  notificationDescription,
  notificationHref,
  notificationKindLabel,
} from "@/lib/notifications/types";
import { AdminButton } from "@/components/admin/ui/admin-button";

/**
 * Notifications feed (Phase 19). Client component mirroring the newsletter
 * table pattern: each action calls its server action with a FormData, then
 * refreshes the page data on success and shows a plain error on failure. The
 * list is rendered as a semantic list; unread state is marked by both colour
 * and a text label, never colour alone.
 */

function formatDate(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

type NotificationsListProps = {
  items: AdminNotificationListItem[];
};

export function NotificationsList({ items }: NotificationsListProps) {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function runAction(
    id: string,
    type: string,
    action: (formData: FormData) => Promise<NotificationActionState>,
  ) {
    setBusyId(id);
    setError(null);
    const formData = new FormData();
    formData.set("id", id);
    formData.set("type", type);
    const result = await action(formData);
    setBusyId(null);
    if (result.ok) {
      router.refresh();
    } else {
      setError(result.error ?? "This notification could not be updated.");
    }
  }

  return (
    <>
      <ul className="divide-y divide-line">
        {items.map((item) => {
          const unread = !item.readAt && !item.dismissedAt;
          const href = notificationHref(item.type, item.entityId);
          return (
            <li
              key={item.id}
              className={`flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center ${
                unread ? "bg-gold-400/10" : "bg-paper"
              }`}
            >
              <div className="flex min-w-0 flex-1 items-start gap-3">
                {unread ? (
                  <span
                    aria-hidden="true"
                    className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-gold-500"
                  />
                ) : null}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wide text-ink-faint">
                      {notificationKindLabel(item.type)}
                    </span>
                    {unread ? (
                      <span className="text-xs font-medium text-gold-600">Unread</span>
                    ) : null}
                    <span className="text-xs text-ink-faint">{formatDate(item.createdAt)}</span>
                  </div>
                  <p
                    className={`mt-1 text-sm ${
                      unread ? "font-medium text-ink" : "text-ink-soft"
                    }`}
                  >
                    {notificationDescription(item)}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2 sm:justify-end">
                <Link
                  href={href}
                  className="text-sm text-navy-700 underline underline-offset-2 hover:text-navy-900"
                >
                  View
                </Link>
                {unread ? (
                  <AdminButton
                    size="sm"
                    variant="ghost"
                    disabled={busyId === item.id}
                    onClick={() => void runAction(item.id, item.type, adminMarkNotificationRead)}
                  >
                    Mark read
                  </AdminButton>
                ) : null}
                <AdminButton
                  size="sm"
                  variant="ghost"
                  disabled={busyId === item.id}
                  onClick={() => void runAction(item.id, item.type, adminDismissNotification)}
                >
                  Dismiss
                </AdminButton>
              </div>
            </li>
          );
        })}
      </ul>

      {error ? (
        <div role="alert" className="px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      ) : null}
    </>
  );
}