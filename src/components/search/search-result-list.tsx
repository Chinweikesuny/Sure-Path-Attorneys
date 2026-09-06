import Link from "next/link";
import type { SearchResult, SearchResultKind } from "@/lib/queries/search";

const KIND_LABEL: Record<SearchResultKind, string> = {
  article: "Article",
  report: "Monthly Report",
  "practice-area": "Practice Area",
  job: "Job",
  "team-member": "Team Member",
};

function formatDate(date: Date | null): string {
  if (!date) return "";
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

type SearchResultListProps = {
  results: SearchResult[];
};

/**
 * One semantic list of cross-type search results. Each item states its content
 * type explicitly so every row is self-describing without the surrounding
 * heading. Linking and ordering live in this component; ranking is done in SQL.
 */
export function SearchResultList({ results }: SearchResultListProps) {
  if (results.length === 0) {
    return (
      <p className="text-ink-soft">
        Nothing matched your search. Try a different word or phrase, or browse
        the menus above for what you need.
      </p>
    );
  }

  return (
    <ol className="flex flex-col gap-10">
      {results.map((result) => (
        <li key={`${result.kind}:${result.url}`}>
          <article className="border-t border-line pt-5">
            <p className="overline text-gold-600">{KIND_LABEL[result.kind]}</p>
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