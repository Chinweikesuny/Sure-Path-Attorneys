import type { ReactNode } from "react";

type AdminTableProps = {
  headers: string[];
  children: ReactNode;
  caption?: string;
  minWidthClassName?: string;
};

export function AdminTable({ headers, children, caption, minWidthClassName = "min-w-[640px]" }: AdminTableProps) {
  return (
    <div className="overflow-x-auto overscroll-x-contain">
      <table className={`w-full border-collapse text-left text-sm ${minWidthClassName}`}>
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead>
          <tr className="border-b border-line">
            {headers.map((header) => (
              <th
                key={header}
                scope="col"
                className="px-3 py-2.5 text-xs uppercase tracking-[var(--tracking-overline)] text-ink-faint sm:px-4"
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
    <td className={`px-3 py-3 align-middle sm:px-4 ${className ?? ""}`}>
      <span className={strong ? "font-medium text-ink" : "text-ink-soft"}>{children}</span>
    </td>
  );
}
