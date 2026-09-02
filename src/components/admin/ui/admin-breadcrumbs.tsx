import Link from "next/link";

export type Crumb = { label: string; href?: string };

/**
 * Compact breadcrumb trail shown in the admin top bar. The final item is the
 * current page and is rendered as plain text.
 */
export function AdminBreadcrumbs({ items }: { items: Crumb[] }) {
  return (
    <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-sm">
      {items.map((item, index) => {
        const last = index === items.length - 1;
        return (
          <span key={item.label} className="flex items-center gap-1.5">
            {index > 0 && (
              <span aria-hidden="true" className="text-ink-faint">
                /
              </span>
            )}
            {last || !item.href ? (
              <span
                aria-current={last ? "page" : undefined}
                className={last ? "font-medium text-ink" : "text-ink-faint"}
              >
                {item.label}
              </span>
            ) : (
              <Link
                href={item.href}
                className="text-ink-soft transition-colors hover:text-navy-800"
              >
                {item.label}
              </Link>
            )}
          </span>
        );
      })}
    </nav>
  );
}