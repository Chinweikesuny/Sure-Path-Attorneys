import { Container } from "@/components/ui/container";
import { Overline } from "@/components/ui/overline";
import { Button } from "@/components/ui/button";
import { InsightCard } from "@/components/content/insight-card";
import { insights } from "@/content/insights";

/**
 * Homepage insights preview. Structured like a legal publication — one
 * featured piece of editorial alongside further listings — not a generic
 * blog card grid.
 */
export function Insights() {
  const featured = insights.find((insight) => insight.featured) ?? insights[0];
  const rest = insights.filter((insight) => insight.slug !== featured?.slug).slice(0, 2);

  return (
    <section>
      <Container className="py-[var(--spacing-section)]">
        <div className="mb-12 grid gap-6 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-8">
            <Overline>Insights</Overline>
            <h2 className="h1 mt-6 text-navy-900">
              Commentary on the business of law.
            </h2>
          </div>
          <div className="lg:col-span-4 lg:justify-self-end">
            <p className="max-w-sm text-[0.9375rem] text-ink-soft">
              Selected analysis on governance, disputes, regulation and the
              commercial realities shaping Nigerian business.
            </p>
          </div>
        </div>

        {featured && <InsightCard insight={featured} featured className="pb-12" />}

        <div className="grid gap-10 border-t border-line pt-12 lg:grid-cols-2">
          {rest.map((insight) => (
            <InsightCard key={insight.slug} insight={insight} />
          ))}
        </div>

        <div className="mt-12">
          <Button href="/insights" variant="ghost">
            View all insights →
          </Button>
        </div>
      </Container>
    </section>
  );
}
