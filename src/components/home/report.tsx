import Link from "next/link";
import { Container } from "@/components/ui/container";
import { Overline } from "@/components/ui/overline";
import { Button } from "@/components/ui/button";
import { currentReport } from "@/content/reports";

/**
 * Monthly Insight Report feature. Treated as a premium publication distinct
 * from ordinary insights — a large editorial feature with a mock cover
 * treatment and clear "Read the report" / "View archive" actions.
 */
export function Report() {
  return (
    <section className="bg-sand">
      <Container className="py-[var(--spacing-section)]">
        <div className="grid gap-12 lg:grid-cols-12 lg:items-center">
          {/* Editorial copy */}
          <div className="lg:col-span-7">
            <Overline>Monthly Insight Report</Overline>
            <p className="mt-6 text-[0.8125rem] uppercase tracking-[0.18em] text-ink-faint">
              {currentReport.edition}
            </p>
            <h2 className="h1 mt-3 text-navy-900">{currentReport.title}</h2>
            <p className="mt-6 max-w-xl text-ink-soft">
              {currentReport.executiveSummary}
            </p>

            <ul className="mt-8 flex flex-col gap-3">
              {currentReport.topics.slice(0, 3).map((topic) => (
                <li key={topic.title} className="flex items-baseline gap-3 text-[0.9375rem]">
                  <span aria-hidden="true" className="h-px w-6 shrink-0 translate-y-[-4px] bg-gold-500" />
                  <span className="text-navy-900">{topic.title}</span>
                  <span className="text-ink-faint">— {topic.detail}</span>
                </li>
              ))}
            </ul>

            <div className="mt-10 flex flex-wrap gap-4">
              <Button href="/reports/current" variant="solid">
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
              href="/reports/current"
              className="group block"
              aria-label={`Read ${currentReport.month} ${currentReport.year} report`}
            >
              <div className="relative aspect-[4/5] overflow-hidden bg-navy-800 p-8">
                <div aria-hidden="true" className="absolute inset-x-0 top-0 h-1 bg-gold-500" />
                <div className="flex h-full flex-col justify-between">
                  <div>
                    <p className="overline text-gold-300">Monthly Insight Report</p>
                    <p className="mt-2 text-[0.8125rem] uppercase tracking-[0.18em] text-paper/50">
                      {currentReport.month} {currentReport.year}
                    </p>
                  </div>
                  <div className="h3 max-w-[24ch] text-paper">{currentReport.title}</div>
                  <p className="text-small text-paper/50">{currentReport.edition}</p>
                </div>
              </div>
            </Link>
          </div>
        </div>
      </Container>
    </section>
  );
}
