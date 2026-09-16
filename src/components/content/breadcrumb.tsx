import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";

export type Crumb = { label: string; href?: string };

type BreadcrumbProps = {
  items: Crumb[];
  className?: string;
};

/**
 * Accessible breadcrumb with structured-data-friendly markup. The final item
 * is rendered as the current page (no link). Hidden on the smallest screens.
 */
export async function Breadcrumb({ items, className }: BreadcrumbProps) {
  const t = await getTranslations("common");
  return (
    <nav aria-label={t("breadcrumbAria")} className={cn("hidden sm:block", className)}>
      <ol className="flex flex-wrap items-center gap-2 text-small text-ink-faint">
        {items.map((item, index) => {
          const isLast = index === items.length - 1;
          return (
            <li key={item.label} className="flex items-center gap-2">
              {index > 0 && (
                <span aria-hidden="true" className="text-ink-faint/60">
                  /
                </span>
              )}
              {isLast || !item.href ? (
                <span
                  aria-current={isLast ? "page" : undefined}
                  className={isLast ? "text-ink-soft" : ""}
                >
                  {item.label}
                </span>
              ) : (
                <Link
                  href={item.href}
                  className="transition-colors hover:text-gold-600"
                >
                  {item.label}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}