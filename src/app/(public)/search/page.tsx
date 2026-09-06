import type { Metadata } from "next";
import { headers } from "next/headers";
import { PageHeader } from "@/components/content/page-header";
import { Container } from "@/components/ui/container";
import { SearchForm } from "@/components/search/search-form";
import { SearchResultList } from "@/components/search/search-result-list";
import { SearchPagination } from "@/components/search/search-pagination";
import { siteConfig } from "@/lib/site";
import { parseSearchPage, validateSearchQuery } from "@/lib/search/validate";
import { searchPublishedContent, type SearchPage } from "@/lib/queries/search";
import { clientIp, consumeRateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Search",
  robots: { index: false, follow: false },
  alternates: {
    canonical: new URL("/search", siteConfig.url).toString(),
  },
};

type SearchParams = Promise<{ q?: string | string[]; page?: string | string[] } | undefined>;

const SEARCH_PER_IP_LIMIT = 30;
const SEARCH_PER_IP_WINDOW_MS = 60_000;

const LIMITED_MESSAGE =
  "Search is temporarily limited. Please try again shortly.";

function firstValue(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value;
}

export default async function SearchPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const rawQuery = firstValue(params?.q)?.trim() ?? "";
  const rawPage = firstValue(params?.page);

  const validation = validateSearchQuery(rawQuery);
  const formError = validation.ok ? null : validation.reason === "too-long" ? validation.message : null;

  let resultsState: "idle" | "limited" | "ready" = "idle";
  let search: SearchPage | null = null;

  if (validation.ok) {
    const requestHeaders = await headers();
    const ip = clientIp(requestHeaders);
    const limiter = consumeRateLimit(`search:ip:${ip}`, {
      limit: SEARCH_PER_IP_LIMIT,
      windowMs: SEARCH_PER_IP_WINDOW_MS,
    });
    if (!limiter.ok) {
      resultsState = "limited";
    } else {
      search = await searchPublishedContent(validation.query, parseSearchPage(rawPage));
      resultsState = "ready";
    }
  }

  return (
    <div>
      <PageHeader
        overline="Search"
        title="Search the site"
        lead="Find articles, monthly reports, practice areas, careers and team profiles across the Sure Path Attorneys website."
      />

      <Container className="py-[var(--spacing-section)]">
        <SearchForm
          defaultValue={rawQuery}
          error={formError}
          className="max-w-3xl"
        />

        {resultsState === "idle" ? (
          <p className="mt-8 max-w-2xl text-ink-soft">
            Enter a word or phrase to search across the site. Results are not
            indexed by search engines.
          </p>
        ) : null}

        {resultsState === "limited" ? (
          <p role="status" className="mt-8 max-w-2xl text-ink-soft">
            {LIMITED_MESSAGE}
          </p>
        ) : null}

        {resultsState === "ready" && search ? (
          <section
            aria-labelledby="search-results-heading"
            className="mt-14"
          >
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h2 id="search-results-heading" className="h2 text-navy-900">
                Results for &ldquo;{search.query}&rdquo;
              </h2>
              <p className="text-small text-ink-faint">
                {search.total === 0
                  ? "no matches"
                  : `${search.total} match${search.total === 1 ? "" : "es"}`}
              </p>
            </div>
            {search.total > 0 ? (
              <>
                <div className="mt-10">
                  <SearchResultList results={search.results} />
                </div>
                <SearchPagination
                  query={search.query}
                  currentPage={search.page}
                  totalPages={search.totalPages}
                />
              </>
            ) : (
              <div className="mt-10">
                <SearchResultList results={search.results} />
              </div>
            )}
          </section>
        ) : null}
      </Container>
    </div>
  );
}