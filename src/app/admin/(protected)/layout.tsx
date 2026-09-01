import Link from "next/link";
import type { ReactNode } from "react";
import { requireAdmin } from "@/lib/auth/session";
import { SignOutButton } from "@/components/admin/sign-out-button";
import { ROLE_PERMISSIONS } from "@/lib/auth/rbac";

const PLACEHOLDER_SECTIONS = [
  "Team",
  "Practice Areas",
  "Insights",
  "Reports",
  "Careers",
  "Media",
  "Site",
  "Administrators",
  "Audit",
] as const;

/**
 * Authenticated admin shell. `requireAdmin()` runs server-side on every
 * request, so an unauthenticated visitor or a SUSPENDED/DISABLED administrator
 * is redirected before any dashboard markup is served.
 */
export default async function AdminShellLayout({
  children,
}: {
  children: ReactNode;
}) {
  const current = await requireAdmin();
  const permissionCount = ROLE_PERMISSIONS[current.admin.role].length;

  return (
    <>
      <header className="border-b border-line bg-paper">
        <div className="mx-auto flex w-full max-w-[var(--container-width)] items-center justify-between gap-4 px-[var(--gutter)] py-4">
          <div className="flex items-baseline gap-3">
            <span className="font-serif text-lg text-navy-900">Sure Path Attorneys</span>
            <span className="rounded-[var(--radius-blob)] bg-sand-deep px-2 py-0.5 text-xs uppercase tracking-[var(--tracking-overline)] text-ink-faint">
              Admin
            </span>
          </div>
          <div className="flex items-center gap-4">
            <div className="hidden text-right sm:block">
              <p className="text-sm font-medium text-ink">{current.admin.name}</p>
              <p className="text-xs text-ink-faint">
                {current.admin.email} · {current.admin.role}
              </p>
            </div>
            <SignOutButton />
          </div>
        </div>
      </header>

      <nav className="border-b border-line bg-paper/60">
        <div className="mx-auto flex w-full max-w-[var(--container-width)] flex-wrap items-center gap-x-6 gap-y-1 px-[var(--gutter)] py-3 text-sm">
          <Link
            href="/admin"
            className="font-medium text-navy-800 underline-offset-4 hover:underline"
          >
            Overview
          </Link>
          {PLACEHOLDER_SECTIONS.map((label) => (
            <span
              key={label}
              title="Available in the Phase 5 admin CMS"
              className="cursor-not-allowed text-ink-faint"
            >
              {label}
            </span>
          ))}
          <Link
            href="/"
            className="ml-auto text-ink-soft underline-offset-4 hover:text-navy-800 hover:underline"
          >
            View public site →
          </Link>
        </div>
      </nav>

      <main className="flex-1">
        <div className="mx-auto w-full max-w-[var(--container-width)] px-[var(--gutter)] py-[var(--spacing-section-sm)]">
          {children}
        </div>
      </main>

      <footer className="border-t border-line bg-paper/40">
        <div className="mx-auto flex w-full max-w-[var(--container-width)] items-center justify-between gap-4 px-[var(--gutter)] py-4 text-xs text-ink-faint">
          <span>
            Signed in as {current.admin.name} ({current.admin.role}) —{" "}
            {permissionCount} permissions
          </span>
          <span>Admin console — Phase 4 foundation</span>
        </div>
      </footer>
    </>
  );
}