import type { ReactNode } from "react";

type AdminTableProps = {
  headers: string[];
  children: ReactNode;
  /** Accessible caption (optional). */
  caption?: string;
};

/**
 * Lightweight responsive table. Rows wrap on small screens rather than forcing
 * horizontal scroll; use sparingly and prefer card/stat layouts on mobile.
 * Column widths are driven by the content, not fixed.
 */
export function AdminTable({ headers, children, caption }: AdminTableProps) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-left text-sm">
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead>
          <tr className="border-b border-line">
            {headers.map((header) => (
              <th
                key={header}
                scope="col"
                className="px-4 py-2.5 text-xs uppercase tracking-[var(--tracking-overline)] text-ink-faint"
              >
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">{children}</tbody>
      </table>
    </div>
  );
}

export function AdminTableRow({ children }: { children: ReactNode }) {
  return <tr className="transition-colors hover:bg-sand/60">{children}</tr>;
}

export function AdminTableCell({
  children,
  className,
  strong,
}: {
  children: ReactNode;
  className?: string;
  strong?: boolean;
}) {
  return (
    <td className={`px-4 py-3 align-middle ${className ?? ""}`}>
      <span className={strong ? "font-medium text-ink" : "text-ink-soft"}>{children}</span>
    </td>
  );
}