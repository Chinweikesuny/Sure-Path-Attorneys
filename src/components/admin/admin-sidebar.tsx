"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import type { AdminNavGroup, AdminNavItem } from "@/lib/admin-nav";

type AdminSidebarProps = {
  /** Nav groups already filtered to the administrator's permissions (server-side). */
  groups: AdminNavGroup[];
};

function findActive(groups: AdminNavGroup[], pathname: string): AdminNavItem | undefined {
  const items = groups.flatMap((group) => group.items);
  return items
    .filter((item) => pathname === item.href || pathname.startsWith(`${item.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0];
}

/**
 * Navigation sidebar. The set of items is resolved server-side and passed in.
 * - Desktop (lg+): a fixed 16rem column.
 * - Mobile: a floating menu button opens a slide-over panel with focus
 *   management, Escape-to-close and an overlay to dismiss.
 */
export function AdminSidebar({ groups }: AdminSidebarProps) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const activeItem = findActive(groups, pathname);

  // Escape-to-close + move focus into the panel when opened.
  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileOpen(false);
        buttonRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    const raf = window.requestAnimationFrame(() => {
      panelRef.current?.querySelector<HTMLElement>("a, button")?.focus();
    });
    return () => {
      window.removeEventListener("keydown", onKey);
      window.cancelAnimationFrame(raf);
    };
  }, [mobileOpen]);

  return (
    <>
      {/* Desktop fixed column */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 bg-navy-900 lg:block">
        <SidebarBody groups={groups} activeHref={activeItem?.href} />
      </aside>

      {/* Mobile menu button */}
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setMobileOpen((v) => !v)}
        aria-expanded={mobileOpen}
        aria-controls="admin-mobile-nav"
        aria-label={mobileOpen ? "Close navigation" : "Open navigation"}
        className="fixed left-4 top-4 z-50 flex h-10 w-10 items-center justify-center rounded-[var(--radius-blob)] border border-line bg-paper text-navy-800 shadow-sm lg:hidden"
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
          {mobileOpen ? (
            <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
          ) : (
            <path d="M3 6h18M3 12h18M3 18h18" strokeLinecap="round" />
          )}
        </svg>
      </button>

      {/* Mobile overlay + slide-over */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div
            className="absolute inset-0 bg-navy-950/50"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <div
            ref={panelRef}
            id="admin-mobile-nav"
            role="dialog"
            aria-modal="true"
            aria-label="Admin navigation"
            className="absolute inset-y-0 left-0 w-72 max-w-[85vw] overflow-y-auto border-r border-line bg-navy-900 shadow-[0_24px_60px_-30px_rgba(4,13,32,0.6)]"
          >
            <SidebarBody
              groups={groups}
              activeHref={activeItem?.href}
              onNavigate={() => setMobileOpen(false)}
            />
          </div>
        </div>
      )}
    </>
  );
}

function SidebarBody({
  groups,
  activeHref,
  onNavigate,
}: {
  groups: AdminNavGroup[];
  activeHref?: string;
  onNavigate?: () => void;
}) {
  return (
    <nav aria-label="Admin" className="flex h-full flex-col">
      <div className="flex items-baseline gap-2.5 border-b border-[var(--color-line-on-dark)] px-5 py-4">
        <span className="font-serif text-base text-paper">Sure Path Attorneys</span>
        <span className="text-[0.6875rem] uppercase tracking-[var(--tracking-overline)] text-gold-300">
          Admin
        </span>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-5">
        {groups.map((group) => (
          <div key={group.section} className="mb-6">
            <p className="px-3 pb-2 text-[0.6875rem] uppercase tracking-[var(--tracking-overline)] text-paper/35">
              {group.section}
            </p>
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const active = item.href === activeHref;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      title={item.description}
                      onClick={onNavigate}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex items-center justify-between rounded-[var(--radius-blob)] px-3 py-2 text-sm transition-colors",
                        active
                          ? "bg-paper/10 text-paper"
                          : "text-paper/70 hover:bg-paper/5 hover:text-paper",
                      )}
                    >
                      {item.label}
                      {active && (
                        <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-gold-500" />
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>

      <div className="border-t border-[var(--color-line-on-dark)] px-5 py-3 text-[0.6875rem] text-paper/35">
        Administrative Console
      </div>
    </nav>
  );
}