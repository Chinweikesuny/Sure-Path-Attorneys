import Link from "next/link";
import { Container } from "@/components/ui/container";
import { Overline } from "@/components/ui/overline";
import { Button } from "@/components/ui/button";
import { getCurrentReport } from "@/lib/queries/reports";

/**
 * Monthly Insight Report feature. Treated as a premium publication distinct
 * from ordinary insights — a large editorial feature with a cover treatment
 * and clear "Read the report" / "View archive" actions. The edition is the
 * firm's current published report (determinate rule: greatest publishedAt).
 * Renders nothing until a published edition exists.
 */
export async function Report() {
  const current = await getCurrentReport();
  if (!current) return null;

  return (
    <section className="bg-sand">
      <Container className="py-[var(--spacing-section)]">
        <div className="grid gap-12 lg:grid-cols-12 lg:items-center">
          {/* Editorial copy */}
          <div className="lg:col-span-7">
            <Overline>Monthly Insight Report</Overline>
            <p className="mt-6 text-[0.8125rem] uppercase tracking-[0.18em] text-ink-faint">
              {current.issueLabel}
            </p>
            <h2 className="h1 mt-3 text-navy-900">{current.title}</h2>
            <p className="mt-6 max-w-xl text-ink-soft">
              {current.summary}
            </p>

            <div className="mt-10 flex flex-wrap gap-4">
              <Button href={`/reports/${current.slug}`} variant="solid">
                Read the report
              </Button>
              <Button href="/reports/archive" variant="outline">
                View archive
              </Button>
            </div>
          </div>

          {/* Publication cover treatment */}
          <div className="lg:col-span-5">
            <Link
              href={`/reports/${current.slug}`}
              className="group block"
              aria-label={`Read ${current.issueLabel} report`}
            >
              <div className="relative aspect-[4/5] overflow-hidden bg-navy-800 p-8">
                <div aria-hidden="true" className="absolute inset-x-0 top-0 h-1 bg-gold-500" />
                <div className="flex h-full flex-col justify-between">
                  <div>
                    <p className="overline text-gold-300">Monthly Insight Report</p>
                    <p className="mt-2 text-[0.8125rem] uppercase tracking-[0.18em] text-paper/50">
                      {current.issueLabel}
                    </p>
                  </div>
                  <div className="h3 max-w-[24ch] text-paper">{current.title}</div>
                  <p className="text-small text-paper/50">{current.issueLabel}</p>
                </div>
              </div>
            </Link>
          </div>
        </div>
      </Container>
    </section>
  );
}
