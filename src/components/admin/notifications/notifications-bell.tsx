import Link from "next/link";

/**
 * Notifications bell for the admin top bar (Phase 19). Pure presentational link:
 * the unread count is computed server-side in the protected shell and passed in,
 * so the badge reflects a fresh query on every render with no client polling.
 */
export function NotificationsBell({ unreadCount }: { unreadCount: number }) {
  return (
    <Link
      href="/admin/notifications"
      aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ""}`}
      className="relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-blob)] border border-line text-ink-soft transition-colors hover:border-navy-800 hover:text-navy-800"
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
        <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {unreadCount > 0 && (
        <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-gold-500 px-1 text-[11px] font-semibold text-navy-900">
          <span aria-hidden="true">{unreadCount > 99 ? "99+" : unreadCount}</span>
          <span className="sr-only">{unreadCount} unread</span>
        </span>
      )}
    </Link>
  );
}
