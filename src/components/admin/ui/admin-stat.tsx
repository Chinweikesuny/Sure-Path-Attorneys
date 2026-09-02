import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

type AdminStatProps = {
  label: string;
  value: ReactNode;
  hint?: string;
  /** Optional leading icon slot. */
  icon?: ReactNode;
};

/** A single database-backed metric cell for the dashboard. */
export function AdminStat({ label, value, hint, icon }: AdminStatProps) {
  return (
    <div className="rounded-[var(--radius-blob)] border border-line bg-paper p-5">
      <div className="flex items-center gap-3">
        {icon && (
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--radius-blob)] bg-navy-800/5 text-navy-800">
            {icon}
          </span>
        )}
        <p className="text-xs uppercase tracking-[var(--tracking-overline)] text-ink-faint">
          {label}
        </p>
      </div>
      <p className={cn("mt-3 font-serif text-3xl text-navy-900", icon ? "ml-12" : null)}>{value}</p>
      {hint && <p className="mt-1 text-xs text-ink-faint">{hint}</p>}
    </div>
  );
}