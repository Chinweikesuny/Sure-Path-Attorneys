import { PageHeader } from "@/components/content/page-header";
import { Container } from "@/components/ui/container";
import { Button } from "@/components/ui/button";
import { buildMetadata } from "@/lib/seo";
import { currentReport } from "@/content/reports";

export const metadata = buildMetadata({
  title: `Current Report — ${currentReport.month} ${currentReport.year}`,
  description: currentReport.executiveSummary,
  path: "/reports/current",
});

export default function CurrentReportPage() {
  return (
    <div>
      <PageHeader
        overline="Monthly Insight Report"
        title={currentReport.title}
        lead={currentReport.executiveSummary}
        crumbs={[{ label: "Reports", href: "/reports" }, { label: `${currentReport.month} ${currentReport.year}` }]}
      >
        <div className="flex flex-wrap items-center gap-4 text-small text-ink-faint">
          <span>
            {currentReport.month} {currentReport.year} · {currentReport.edition}
          </span>
          <span aria-hidden="true">·</span>
          <span>{currentReport.contributors.join(", ")}</span>
        </div>
      </PageHeader>

      <Container className="py-[var(--spacing-section)]">
        <div className="grid gap-12 lg:grid-cols-12">
          <article className="lg:col-span-8">
            <h2 className="h2 text-navy-900">From the editor</h2>
            <div className="prose-editorial mt-6">
              <p className="lead">{currentReport.executiveSummary}</p>
            </div>

            <div className="mt-12">
              {currentReport.topics.map((topic, index) => (
                <div
                  key={topic.title}
                  className="border-t border-line py-8 first:border-t-0"
                >
                  <div className="flex items-baseline gap-5">
                    <span aria-hidden="true" className="overline text-gold-600">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <div>
                      <h3 className="h3 text-navy-900">{topic.title}</h3>
                      <p className="mt-2 text-[0.9375rem] text-ink-soft">{topic.detail}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-12 rounded-[var(--radius-blob)] border border-line bg-sand p-8">
              <h3 className="h4 text-navy-900">Download the report</h3>
              <p className="mt-2 max-w-xl text-[0.9375rem] text-ink-soft">
                A PDF edition of this report will be available here once the
                firm&rsquo;s genuine publication is ready.
              </p>
              <div className="mt-5">
                <Button href="/reports/archive" variant="outline">
                  View previous editions
                </Button>
              </div>
            </div>
          </article>
        </div>
      </Container>
    </div>
  );
}
