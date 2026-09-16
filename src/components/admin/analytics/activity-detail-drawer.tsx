"use client";

import { useCallback, useEffect, useRef } from "react";
import type { ActivityDetail } from "@/lib/analytics";
import { formatRelativeTime } from "@/lib/admin/format";

const CATEGORY_DOT_COLORS: Record<string, string> = {
  reports: "#081840",
  content: "#A88038",
  enquiries: "#46536B",
  careers: "#8F6B2C",
  newsletter: "#122A63",
  media: "#081840",
  administration: "#A88038",
};

const FULL_DATE_FORMATTER = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  second: "2-digit",
});

function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase();
}

type ActivityDetailDrawerProps = {
  detail: ActivityDetail;
  open: boolean;
  onClose: () => void;
};

const FOCUS_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function ActivityDetailDrawer({ detail, open, onClose }: ActivityDetailDrawerProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const previouslyFocused = useRef<HTMLElement | null>(null);

  const handleKeyDown = useCallback(
    (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
        return;
      }
      if (event.key !== "Tab" || !panelRef.current) return;
      const focusables = Array.from(panelRef.current.querySelectorAll<HTMLElement>(FOCUS_SELECTOR)).filter(
        (el) => el.offsetParent !== null,
      );
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    },
    [onClose],
  );

  useEffect(() => {
    if (!open) return;
    previouslyFocused.current = document.activeElement as HTMLElement | null;
    document.addEventListener("keydown", handleKeyDown);
    const raf = window.requestAnimationFrame(() => {
      panelRef.current?.querySelector<HTMLElement>(FOCUS_SELECTOR)?.focus();
    });
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      window.cancelAnimationFrame(raf);
      previouslyFocused.current?.focus();
    };
  }, [open, handleKeyDown]);

  if (!open) return null;

  const actorInitials = detail.actor?.name ? initials(detail.actor.name) : null;
  const dotColor = CATEGORY_DOT_COLORS[detail.source] ?? "#081840";
  const hasChanges = detail.changes.length > 0;
  const hasTechnical =
    detail.technical !== null &&
    (detail.technical.metadata.length > 0 ||
      detail.technical.entityId ||
      detail.technical.ipAddress ||
      detail.technical.userAgent);

  return (
    <div
      className="fixed inset-0 z-50"
      role="dialog"
      aria-modal="true"
      aria-labelledby="activity-drawer-title"
    >
      <style>{`
        @keyframes activityDrawerIn {
          from { transform: translateX(8px); opacity: 0.7; }
          to   { transform: none;            opacity: 1;   }
        }
      `}</style>
      <div className="absolute inset-0 bg-navy-950/50" onClick={onClose} aria-hidden="true" />
      <div
        ref={panelRef}
        className="absolute inset-y-0 right-0 flex w-full max-w-md flex-col border-l border-line bg-paper shadow-[0_24px_60px_-30px_rgba(4,13,32,0.4)]"
        style={{ animation: "activityDrawerIn 0.18s ease-out" }}
      >
        {/* ── Header ─────────────────────────────────────────────────────── */}
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-line px-6 pb-4 pt-6">
          <div>
            <p
              id="activity-drawer-title"
              className="text-[10px] uppercase tracking-[var(--tracking-overline)] text-ink-faint"
            >
              Activity details
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close activity details"
            className="-m-1 flex h-8 w-8 shrink-0 items-center justify-center text-ink-faint transition-colors hover:text-navy-800"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        {/* ── Body ───────────────────────────────────────────────────────── */}
        <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-6 pt-5 text-sm text-ink-soft">
          {/* Action badge */}
          <div className="mb-6 flex items-center gap-2">
            <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: dotColor }} />
            <span className="inline-flex items-center rounded-full bg-navy-800/5 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[var(--tracking-overline)] text-navy-800">
              {detail.actionLabel}
            </span>
          </div>

          {/* Actor */}
          <section className="mb-6">
            <dt className="text-[10px] uppercase tracking-[var(--tracking-overline)] text-ink-faint">
              Performed by
            </dt>
            <dd className="mt-2 flex items-center gap-3">
              {actorInitials ? (
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-navy-800 text-xs font-medium text-paper">
                  {actorInitials}
                </span>
              ) : (
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-sand-deep text-[10px] font-semibold uppercase tracking-wider text-ink-soft">
                  Public
                </span>
              )}
              <div>
                <p className="text-sm font-medium text-navy-900">{detail.actor?.name ?? "Website visitor"}</p>
                <p className="text-xs text-ink-faint">
                  {detail.actor ? detail.actor.role : "No administrator associated"}
                </p>
              </div>
            </dd>
          </section>

          {/* When */}
          <section className="mb-6">
            <dt className="text-[10px] uppercase tracking-[var(--tracking-overline)] text-ink-faint">
              Date & time
            </dt>
            <dd className="mt-1.5 text-sm text-navy-900">
              {FULL_DATE_FORMATTER.format(new Date(detail.timestamp))}
            </dd>
            <dd className="text-xs text-ink-faint">
              {formatRelativeTime(detail.timestamp)}
            </dd>
          </section>

          {/* Resource */}
          {detail.resource && (
            <section className="mb-6">
              <dt className="text-[10px] uppercase tracking-[var(--tracking-overline)] text-ink-faint">
                Resource
              </dt>
              <dd className="mt-1.5 text-sm text-navy-900">
                <span className="font-medium">{detail.resource.typeLabel}</span>
                {detail.resource.name && (
                  <span className="ml-1.5">{detail.resource.name}</span>
                )}
                {!detail.resource.name && detail.resource.id && (
                  <span className="ml-1.5 font-mono text-xs text-ink-faint">
                    #{detail.resource.id.slice(0, 12)}
                  </span>
                )}
              </dd>
            </section>
          )}

          {/* Description */}
          <section className="mb-6">
            <p className="text-sm text-ink-soft leading-relaxed">
              {detail.description}
            </p>
          </section>

          {/* Changes */}
          {hasChanges && (
            <section className="mb-6">
              <h3 className="text-[10px] uppercase tracking-[var(--tracking-overline)] text-ink-faint">
                Changes
              </h3>
              <div className="mt-2 overflow-hidden rounded-[var(--radius-blob)] border border-line">
                <table className="w-full text-left text-sm">
                  <thead className="bg-sand/60">
                    <tr>
                      <th className="px-3 py-2 text-[10px] font-medium uppercase tracking-wide text-ink-faint">
                        Field
                      </th>
                      <th className="px-3 py-2 text-[10px] font-medium uppercase tracking-wide text-ink-faint">
                        Previous
                      </th>
                      <th className="px-3 py-2 text-[10px] font-medium uppercase tracking-wide text-ink-faint">
                        New
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {detail.changes.map((change) => (
                      <tr key={change.field}>
                        <td className="px-3 py-2 font-medium text-navy-900">{change.label}</td>
                        <td className="px-3 py-2 text-ink-soft">
                          {change.previousValue || <span className="text-ink-faint">—</span>}
                        </td>
                        <td className="px-3 py-2 text-ink-soft">
                          {change.newValue || <span className="text-ink-faint">—</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Technical details */}
          {hasTechnical && (
            <details className="group">
              <summary className="cursor-pointer text-[10px] uppercase tracking-[var(--tracking-overline)] text-ink-faint outline-none hover:text-ink-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy-800">
                Technical event details
              </summary>
              <div className="mt-3 space-y-3 rounded-[var(--radius-blob)] border border-line bg-sand/40 p-4">
                <dl className="grid grid-cols-1 gap-x-6 gap-y-2">
                  <div>
                    <dt className="text-[10px] uppercase text-ink-faint">Event ID</dt>
                    <dd className="mt-0.5 break-all font-mono text-xs text-ink">{detail.id}</dd>
                  </div>
                  {detail.technical?.entityId && (
                    <div>
                      <dt className="text-[10px] uppercase text-ink-faint">Resource ID</dt>
                      <dd className="mt-0.5 break-all font-mono text-xs text-ink">
                        {detail.technical.entityId}
                      </dd>
                    </div>
                  )}
                  {detail.technical?.ipAddress && (
                    <div>
                      <dt className="text-[10px] uppercase text-ink-faint">IP address</dt>
                      <dd className="mt-0.5 text-xs text-ink">{detail.technical.ipAddress}</dd>
                    </div>
                  )}
                  {detail.technical?.userAgent && (
                    <div>
                      <dt className="text-[10px] uppercase text-ink-faint">User agent</dt>
                      <dd className="mt-0.5 break-words font-mono text-[11px] text-ink">
                        {detail.technical.userAgent}
                      </dd>
                    </div>
                  )}
                </dl>

                {detail.technical && detail.technical.metadata.length > 0 && (
                  <div>
                    <h4 className="text-[10px] uppercase text-ink-faint">Metadata</h4>
                    <dl className="mt-1.5 grid grid-cols-1 gap-x-6 gap-y-1.5">
                      {detail.technical.metadata.map(({ key, value }) => (
                        <div key={key} className="grid grid-cols-[6rem_1fr] gap-2">
                          <dt className="truncate text-[10px] text-ink-faint">{key}</dt>
                          <dd className="break-words text-xs text-ink">{value || "—"}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                )}

                {detail.technical && detail.technical.metadata.length === 0 && !detail.technical.entityId && !detail.technical.ipAddress && !detail.technical.userAgent && (
                  <p className="text-xs text-ink-faint">No additional technical details recorded.</p>
                )}
              </div>
            </details>
          )}
        </div>
      </div>
    </div>
  );
}