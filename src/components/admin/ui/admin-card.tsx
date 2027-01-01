import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

type AdminCardProps = {
  children: ReactNode;
  className?: string;
  /** Adds a slim title + optional action row above the body. */
  title?: string;
  description?: string;
  action?: ReactNode;
  /** Removes the inner padding for table-like content. */
  flush?: boolean;
};

/** Neutral container used throughout the admin chrome. */
export function AdminCard({
  children,
  className,
  title,
  description,
  action,
  flush,
}: AdminCardProps) {
  return (
    <section
      className={cn(
        "rounded-[var(--radius-blob)] border border-line bg-paper",
        className,
      )}
    >
      {(title || action) && (
        <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
          <div>
            {title && (
              <h2 className="font-serif text-lg text-navy-900">{title}</h2>
            )}
            {description && (
              <p className="mt-0.5 text-sm text-ink-faint">{description}</p>
            )}
          </div>
          {action && <div className="shrink-0 pt-0.5">{action}</div>}
        </div>
      )}
      <div className={cn(flush ? "" : "p-5")}>{children}</div>
    </section>
  );
}
