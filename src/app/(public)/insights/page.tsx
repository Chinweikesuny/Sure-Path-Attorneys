import Link from "next/link";
import { PageHeader } from "@/components/content/page-header";
import { Container } from "@/components/ui/container";
import { InsightCard } from "@/components/content/insight-card";
import { buildMetadata } from "@/lib/seo";
import { getPublishedArticles, getPublishedCategories } from "@/lib/queries/insights";
import { cn } from "@/lib/cn";

export const dynamic = "force-dynamic";

export const metadata = buildMetadata({
  title: "Insights",
  description:
    "Commentary and analysis from Sure Path Attorneys on governance, disputes, regulation and the commercial realities shaping Nigerian business.",
  path: "/insights",
});

export default async function InsightsPage() {
  const [articles, categories] = await Promise.all([getPublishedArticles(), getPublishedCategories()]);
  const [lead, ...rest] = articles;

  return (
    <div>
      <PageHeader
        overline="Insights"
        title="Commentary on the business of law."
        lead="Selected analysis on governance, disputes, regulation and the commercial realities shaping Nigerian business."
      />

      <Container className="py-[var(--spacing-section)]">
        {/* Category filter */}
        {categories.length > 0 && (
          <nav aria-label="Insight categories" className="mb-14 flex flex-wrap gap-3">
            <span
              className={cn(
                "rounded-[var(--radius-blob)] border px-4 py-2 text-[0.8125rem] font-medium uppercase tracking-[0.12em] transition-colors",
                "border-navy-800 bg-navy-800 text-paper",
              )}
            >
              All
            </span>
            {categories.map((category) => (
              <Link
                key={category.slug}
                href={`/insights/category/${category.slug}`}
                className={cn(
                  "rounded-[var(--radius-blob)] border px-4 py-2 text-[0.8125rem] font-medium uppercase tracking-[0.12em] transition-colors",
                  "border-line text-ink-soft hover:border-navy-800 hover:text-navy-800",
                )}
              >
                {category.name}
              </Link>
            ))}
          </nav>
        )}

        {articles.length === 0 ? (
          <p className="text-ink-soft">
            No insights have been published yet. Check back soon.
          </p>
        ) : (
          <>
            {lead && <InsightCard article={lead} featured className="pb-14" />}

            {rest.length > 0 && (
              <div className="grid gap-10 border-t border-line pt-14 lg:grid-cols-2">
                {rest.map((article) => (
                  <InsightCard key={article.slug} article={article} />
                ))}
              </div>
            )}
          </>
        )}
      </Container>
    </div>
  );
}