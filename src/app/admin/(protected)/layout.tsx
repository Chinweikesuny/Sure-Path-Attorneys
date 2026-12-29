import type { ReactNode } from "react";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { navGroupsForRole } from "@/lib/admin-nav";
import { countUnreadNotifications } from "@/lib/notifications/service";
import { AdminSidebar } from "@/components/admin/admin-sidebar";
import { AdminTopbar } from "@/components/admin/admin-topbar";
import { SignOutButton } from "@/components/admin/sign-out-button";
import { NotificationsBell } from "@/components/admin/notifications/notifications-bell";

/**
 * Authenticated CMS shell.
 *
 * `requireAdmin()` runs server-side on every request: an unauthenticated
 * visitor is redirected to /admin/login, and a SUSPENDED/DISABLED account to
 * /admin/unauthorized. Navigation is filtered to the administrator's grants
 * here (server-side) before it ever reaches the sidebar client component, so
 * permission hiding is not a client-side concern — direct access to any route
 * is independently denied by that route's own `requirePermission` guard.
 */
export default async function ProtectedAdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  const current = await requireAdmin();
  const legalStaff = current.admin.role === "ADMIN" || current.admin.role === "LEGAL_USER"
    ? await db.legalStaff.findUnique({ where: { adminUserId: current.admin.id }, select: { role: true, status: true } })
    : null;
  const legalRole = current.admin.role === "SUPER_ADMIN"
    ? "SUPER_ADMIN"
    : legalStaff?.status === "ACTIVE" ? legalStaff.role : null;
  const groups = navGroupsForRole(current.admin.role, legalRole);
  const unreadCount = await countUnreadNotifications(current.admin.id);

  return (
    <div className="min-h-dvh bg-sand text-ink">
      <div className="lg:pl-64">
        <AdminTopbar
          userName={current.admin.name}
          role={current.admin.role}
          avatarUrl={current.user.image}
          actions={
            <>
              <NotificationsBell unreadCount={unreadCount} />
              <Link
                href="/"
                className="hidden items-center gap-1.5 rounded-[var(--radius-blob)] border border-line px-3.5 py-2 text-sm text-ink-soft transition-colors hover:border-navy-800 hover:text-navy-800 md:inline-flex"
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                  <path d="M12 15V3m0 0 4 4m-4-4L8 7" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M4 13v7h16v-7" strokeLinecap="round" />
                </svg>
                View site
              </Link>
              <SignOutButton />
            </>
          }
        />
        <main className="px-4 py-6 sm:px-6 sm:py-8">{children}</main>
      </div>

      <AdminSidebar groups={groups} />
    </div>
  );
}