import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

type AdminEmptyStateProps = {
  title: string;
  description?: string;
  /** Optional action (button/link). Render permission-aware actions here. */
  action?: ReactNode;
  className?: string;
};

/**
 * Reusable empty state for content modules. `action` is where the caller
 * renders a permission-aware primary action (e.g. only when the current
 * administrator holds the CREATE permission for that module).
 */
export function AdminEmptyState({
  title,
  description,
  action,
  className,
}: AdminEmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-[var(--radius-blob)] border border-dashed border-line bg-paper/60 px-6 py-14 text-center",
        className,
      )}
    >
      <span aria-hidden="true" className="flex h-11 w-11 items-center justify-center rounded-[var(--radius-blob)] bg-navy-800/5 text-navy-800">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
          <path d="M7 4h10a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1Z" />
          <path d="M9 8h6M9 12h6M9 16h4" strokeLinecap="round" />
        </svg>
      </span>
      <h3 className="mt-4 font-serif text-lg text-navy-900">{title}</h3>
      {description && (
        <p className="mt-2 max-w-sm text-sm text-ink-soft">{description}</p>
      )}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}