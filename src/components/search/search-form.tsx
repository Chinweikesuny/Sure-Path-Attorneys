import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { SEARCH_QUERY_MAX_LENGTH } from "@/lib/search/validate";

type SearchFormProps = {
  /** The current query, echoed into the input so the URL and control agree. */
  defaultValue?: string;
  /** Server-side validation message shown as an inline field error. */
  error?: string | null;
  className?: string;
};

/**
 * Public search form (server-rendered). A plain GET form targeting `/search` so
 * the query travels in the URL (shareable, back-button friendly, no JS). Uses a
 * visible label plus an accessible hint/error under the control.
 */
export function SearchForm({ defaultValue = "", error = null, className }: SearchFormProps) {
  return (
    <form
      role="search"
      aria-label="Search the site"
      action="/search"
      method="get"
      className={cn("w-full", className)}
    >
      <label htmlFor="site-search" className="overline block">
        Search
      </label>
      <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-start">
        <div className="flex-1">
          <input
            id="site-search"
            name="q"
            type="search"
            enterKeyHint="search"
            maxLength={SEARCH_QUERY_MAX_LENGTH}
            placeholder="e.g. arbitration, corporate advisory, dispute resolution"
            defaultValue={defaultValue}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "search-query-error" : "search-query-hint"}
            className="w-full rounded-[var(--radius-blob)] border border-line bg-paper px-4 py-3 text-sm text-ink outline-none transition-colors placeholder:text-ink-faint focus-visible:ring-2 focus-visible:ring-gold-500"
          />
          {error ? (
            <p id="search-query-error" role="alert" className="mt-2 text-small text-red-600">
              {error}
            </p>
          ) : (
            <p id="search-query-hint" className="mt-2 text-small text-ink-faint">
              Articles, reports, practice areas, jobs and team profiles.
            </p>
          )}
        </div>
        <Button type="submit" size="md">
          Search
        </Button>
      </div>
    </form>
  );
}