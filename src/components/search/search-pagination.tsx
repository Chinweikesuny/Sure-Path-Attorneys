import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";

function paginationHref(query: string, page: number): string {
  const params = new URLSearchParams();
  params.set("q", query);
  if (page > 1) params.set("page", String(page));
  return `/search?${params.toString()}`;
}

type PageOrGap = number | "gap";

/** Compact window of page numbers (1 and last always present). */
function pageNumbers(currentPage: number, totalPages: number): PageOrGap[] {
  if (totalPages <= 9) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const wanted = new Set<number>([1, totalPages, currentPage - 1, currentPage, currentPage + 1]);
  const sorted = [...wanted].filter((p) => p >= 1 && p <= totalPages).sort((a, b) => a - b);
  const pages: PageOrGap[] = [];
  let prev = 0;
  for (const p of sorted) {
    if (p - prev > 1) pages.push("gap");
    pages.push(p);
    prev = p;
  }
  return pages;
}

type SearchPaginationProps = {
  query: string;
  currentPage: number;
  totalPages: number;
};

/**
 * Server-rendered pagination for `/search`. Links preserve the active `q`;
 * "current" carries `aria-current="page"`. Hidden when there is nothing to page
 * through.
 */
export async function SearchPagination({ query, currentPage, totalPages }: SearchPaginationProps) {
  if (totalPages <= 1) return null;

  const t = await getTranslations("searchPagination");

  const linkClass = cn(
    "inline-flex items-center justify-center rounded-[var(--radius-blob)] border px-3 py-2",
    "text-[0.8125rem] font-medium uppercase tracking-[0.12em] transition-colors",
    "border-line text-ink-soft hover:border-navy-800 hover:text-navy-800",
  );
  const currentClass = cn(
    "inline-flex items-center justify-center rounded-[var(--radius-blob)] border px-3 py-2",
    "text-[0.8125rem] font-medium uppercase tracking-[0.12em]",
    "border-navy-800 bg-navy-800 text-paper",
  );

  return (
    <nav aria-label={t("ariaLabel")} className="mt-14">
      <ol className="flex flex-wrap items-center justify-center gap-2">
        {currentPage > 1 ? (
          <li>
            <Link href={paginationHref(query, currentPage - 1)} className={linkClass}>
              {t("previous")}
            </Link>
          </li>
        ) : null}

        {pageNumbers(currentPage, totalPages).map((entry, i) =>
          entry === "gap" ? (
            <li
              key={`gap-${i}`}
              aria-hidden="true"
              className="px-1 text-ink-faint"
            >
              …
            </li>
          ) : (
            <li key={entry}>
              {entry === currentPage ? (
                <span aria-current="page" className={currentClass}>
                  {entry}
                </span>
              ) : (
                <Link href={paginationHref(query, entry)} className={linkClass}>
                  {entry}
                </Link>
              )}
            </li>
          ),
        )}

        {currentPage < totalPages ? (
          <li>
            <Link href={paginationHref(query, currentPage + 1)} className={linkClass}>
              {t("next")}
            </Link>
          </li>
        ) : null}
      </ol>
    </nav>
  );
}