import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import type { SearchResult, SearchResultKind } from "@/lib/queries/search";

function formatDate(date: Date | null): string {
  if (!date) return "";
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

const KIND_LABEL_KEY: Record<SearchResultKind, "article" | "monthlyReport" | "practiceArea" | "job" | "teamMember"> = {
  article: "article",
  report: "monthlyReport",
  "practice-area": "practiceArea",
  job: "job",
  "team-member": "teamMember",
};

type SearchResultListProps = {
  results: SearchResult[];
};

/**
 * One semantic list of cross-type search results. Each item states its content
 * type explicitly so every row is self-describing without the surrounding
 * heading. Linking and ordering live in this component; ranking is done in SQL.
 */
export async function SearchResultList({ results }: SearchResultListProps) {
  const t = await getTranslations("searchResults");

  if (results.length === 0) {
    return (
      <p className="text-ink-soft">
        {t("empty")}
      </p>
    );
  }

  return (
    <ol className="flex flex-col gap-10">
      {results.map((result) => (
        <li key={`${result.kind}:${result.url}`}>
          <article className="border-t border-line pt-5">
            <p className="overline text-gold-600">{t(KIND_LABEL_KEY[result.kind])}</p>
            <h3 className="mt-2 text-[1.35rem] leading-snug text-navy-900">
              <Link
                href={result.url}
                className="transition-colors hover:text-gold-600"
              >
                {result.title}
              </Link>
            </h3>
            {result.summary ? (
              <p className="mt-2 max-w-2xl text-[0.9375rem] leading-relaxed text-ink-soft">
                {result.summary}
              </p>
            ) : null}
            {result.publishedAt ? (
              <p className="mt-3 text-small text-ink-faint">
                <time dateTime={result.publishedAt.toISOString()}>
                  {formatDate(result.publishedAt)}
                </time>
              </p>
            ) : null}
          </article>
        </li>
      ))}
    </ol>
  );
}