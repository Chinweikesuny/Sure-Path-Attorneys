import Link from "next/link";
import { PageHeader } from "@/components/content/page-header";
import { Container } from "@/components/ui/container";
import { InsightCard } from "@/components/content/insight-card";
import { buildMetadata } from "@/lib/seo";
import { insights, insightCategories } from "@/content/insights";
import { cn } from "@/lib/cn";

export const metadata = buildMetadata({
  title: "Insights",
  description:
    "Commentary and analysis from Sure Path Attorneys on governance, disputes, regulation and the commercial realities shaping Nigerian business.",
  path: "/insights",
});

export default function InsightsPage() {
  const featured = insights.find((insight) => insight.featured) ?? insights[0];
  const rest = insights.filter((insight) => insight.slug !== featured?.slug);

  return (
    <div>
      <PageHeader
        overline="Insights"
        title="Commentary on the business of law."
        lead="Selected analysis on governance, disputes, regulation and the commercial realities shaping Nigerian business."
      >
        <p className="text-small text-ink-faint">
          Current articles are sample placeholders demonstrating the publication
          design.
        </p>
      </PageHeader>

      <Container className="py-[var(--spacing-section)]">
        {/* Category filter */}
        <nav aria-label="Insight categories" className="mb-14 flex flex-wrap gap-3">
          <Link
            href="/insights"
            className={cn(
              "rounded-[var(--radius-blob)] border px-4 py-2 text-[0.8125rem] font-medium uppercase tracking-[0.12em] transition-colors",
              "border-navy-800 bg-navy-800 text-paper",
            )}
          >
            All
          </Link>
          {insightCategories.map((category) => (
            <a
              key={category}
              href={`/insights/category/${category}`}
              className={cn(
                "rounded-[var(--radius-blob)] border px-4 py-2 text-[0.8125rem] font-medium uppercase tracking-[0.12em] transition-colors",
                "border-line text-ink-soft hover:border-navy-800 hover:text-navy-800",
              )}
            >
              {category}
            </a>
          ))}
        </nav>

        {featured && <InsightCard insight={featured} featured className="pb-14" />}

        <div className="grid gap-10 border-t border-line pt-14 lg:grid-cols-2">
          {rest.map((insight) => (
            <InsightCard key={insight.slug} insight={insight} />
          ))}
        </div>
      </Container>
    </div>
  );
}
