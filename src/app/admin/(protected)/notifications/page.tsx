import { requirePermission } from "@/lib/auth/session";
import {
  countUnreadNotifications,
  listAdminNotifications,
} from "@/lib/notifications/service";
import {
  AdminCard,
  AdminEmptyState,
  AdminPageHeader,
} from "@/components/admin/ui";
import { AdminFilterBar } from "@/components/admin/admin-filter-bar";
import { NotificationsList } from "@/components/admin/notifications/notifications-list";

export const dynamic = "force-dynamic";

export const metadata = {
  robots: { index: false, follow: false },
};

type SearchParams = Promise<
  | {
      unread?: string | string[];
      page?: string | string[];
    }
  | undefined
>;

function csv(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

/**
 * Notifications feed (Phase 19). Open to every administrator (TEAM_VIEW is the
 * baseline every role holds, so the bell is useful without inventing a new
 * permission). Only notifications addressed to the signed-in administrator are
 * ever queried or rendered.
 */
export default async function AdminNotificationsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const current = await requirePermission("TEAM_VIEW");

  const params = await searchParams;
  const onlyUnread = csv(params?.unread).toLowerCase() === "1";
  const page = Math.max(1, Number.parseInt(csv(params?.page) || "1", 10) || 1);

  const [result, unreadCount] = await Promise.all([
    listAdminNotifications(current.admin.id, { onlyUnread, page }),
    countUnreadNotifications(current.admin.id),
  ]);

  const { items, total, page: currentPage, pageSize } = result;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="mx-auto w-full max-w-6xl space-y-8">
      <AdminPageHeader
        title="Notifications"
        description={
          onlyUnread
            ? "Unread attention items for you."
            : `Attention items for you. ${unreadCount} currently ${unreadCount === 1 ? "is" : "are"} unread.`
        }
      />

      <AdminFilterBar
        selects={[
          {
            name: "unread",
            label: "Filter",
            defaultValue: onlyUnread ? "1" : "",
            options: [
              { value: "", label: "All notifications" },
              { value: "1", label: "Unread only" },
            ],
          },
        ]}
      />

      <p className="text-xs text-ink-faint">
        {total} {total === 1 ? "notification" : "notifications"}
      </p>

      {items.length === 0 ? (
        <AdminEmptyState
          title={onlyUnread ? "You're all caught up" : "No notifications"}
          description={
            onlyUnread
              ? "There are no unread notifications waiting for you."
              : "Assignments, new applications and premium report leads will appear here."
          }
        />
      ) : (
        <AdminCard flush className="overflow-hidden">
          <NotificationsList items={items} />
        </AdminCard>
      )}

      {totalPages > 1 && (
        <nav aria-label="Pagination" className="flex items-center justify-between border-t border-line pt-6 text-sm">
          <span className="text-xs text-ink-faint">
            Page {currentPage} of {totalPages}
          </span>
          <div className="flex gap-2">
            {currentPage > 1 && (
              <a
                href={`/admin/notifications?${qs({ unread: onlyUnread ? "1" : "", page: currentPage - 1 })}`}
                className="rounded-[var(--radius-blob)] border border-line bg-paper px-3 py-1.5 text-sm text-ink-soft transition-colors hover:border-navy-800 hover:text-navy-800"
              >
                ← Previous
              </a>
            )}
            {currentPage < totalPages && (
              <a
                href={`/admin/notifications?${qs({ unread: onlyUnread ? "1" : "", page: currentPage + 1 })}`}
                className="rounded-[var(--radius-blob)] border border-line bg-paper px-3 py-1.5 text-sm text-ink-soft transition-colors hover:border-navy-800 hover:text-navy-800"
              >
                Next →
              </a>
            )}
          </div>
        </nav>
      )}
    </div>
  );
}

function qs(params: Record<string, string | number | undefined>): string {
  const sp = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") sp.set(key, String(value));
  }
  return sp.toString();
}