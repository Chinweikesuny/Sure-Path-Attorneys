"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { AdminBreadcrumbs, type Crumb } from "./ui/admin-breadcrumbs";
import { GlobalSearch } from "./global-search";
import { navItemForPath } from "@/lib/admin-nav";

type AdminTopbarProps = {
  userName: string;
  role: string;
  avatarUrl?: string | null;
  /** Optional trailing actions (e.g. sign-out). */
  actions?: ReactNode;
};

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function roleLabel(role: string): string {
  return role.replace(/_/g, " ").toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
}

/** Top bar: global search on the left, identity + actions on the right. */
export function AdminTopbar({ userName, role, avatarUrl, actions }: AdminTopbarProps) {
  const pathname = usePathname();

  const crumbs: Crumb[] =
    pathname === "/admin"
      ? [{ label: "Admin" }, { label: "Dashboard" }]
      : (() => {
          const item = navItemForPath(pathname);
          return [
            { label: "Admin", href: "/admin" },
            { label: item?.breadcrumb ?? "…" },
          ];
        })();

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-line bg-paper/95 px-4 backdrop-blur sm:gap-4 sm:px-6">
      <div className="hidden min-w-0 shrink xl:block">
        <AdminBreadcrumbs items={crumbs} />
      </div>

      <div className="ml-12 flex min-w-0 flex-1 lg:ml-0 xl:max-w-sm">
        <GlobalSearch />
      </div>

      <div className="flex shrink-0 items-center justify-end gap-3 sm:gap-4">
        <div className="flex items-center gap-3">
          <div className="hidden text-right md:block">
            <p className="max-w-36 truncate text-sm font-medium text-ink">{userName}</p>
            <p className="text-xs text-ink-faint">{roleLabel(role)}</p>
          </div>
          {avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={avatarUrl}
              alt={userName}
              referrerPolicy="no-referrer"
              className="h-9 w-9 rounded-full border border-line object-cover"
            />
          ) : (
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-navy-800 text-xs font-medium text-paper">
              {initials(userName)}
            </span>
          )}
        </div>
        {actions && <div className="flex items-center gap-2">{actions}</div>}
      </div>
    </header>
  );
}
