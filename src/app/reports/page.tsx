import { PageHeader } from "@/components/content/page-header";
import { Container } from "@/components/ui/container";
import { Overline } from "@/components/ui/overline";
import { Button } from "@/components/ui/button";
import { buildMetadata } from "@/lib/seo";
import { currentReport, previousReports } from "@/content/reports";

export const metadata = buildMetadata({
  title: "Monthly Insight Report",
  description:
    "The Monthly Insight Report from Sure Path Attorneys — the firm's publication on the themes and developments shaping Nigerian business.",
  path: "/reports",
});

export default function ReportsPage() {
  return (
    <div>
      <PageHeader
        overline="Monthly Insight Report"
        title="The firm's monthly publication."
        lead="A focused look at the themes and developments shaping Nigerian business — written by our lawyers and available to read online or as a PDF."
      >
        <p className="text-small text-ink-faint">
          Current editions are placeholders and will be replaced with the firm&rsquo;s
          genuine publication before launch.
        </p>
      </PageHeader>

      <Container className="py-[var(--spacing-section)]">
        <div className="grid gap-12 lg:grid-cols-12">
          {/* Current edition */}
          <div className="lg:col-span-7">
            <Overline>Current edition</Overline>
            <p className="mt-3 text-[0.8125rem] uppercase tracking-[0.18em] text-ink-faint">
              {currentReport.edition}
            </p>
            <h2 className="h1 mt-3 text-navy-900">{currentReport.title}</h2>
            <p className="mt-6 max-w-xl text-ink-soft">{currentReport.executiveSummary}</p>
            <div className="mt-8 flex flex-wrap gap-4">
              <Button href="/reports/current" variant="solid">
                Read this edition
              </Button>
              <Button href="/reports/archive" variant="outline">
                View archive
              </Button>
            </div>
          </div>

          {/* Cover treatment */}
          <div className="lg:col-span-5">
            <a
              href="/reports/current"
              className="block"
              aria-label={`Read ${currentReport.month} ${currentReport.year} report`}
            >
              <div className="relative flex aspect-[4/5] flex-col justify-between overflow-hidden bg-navy-800 p-8">
                <div aria-hidden="true" className="absolute inset-x-0 top-0 h-1 bg-gold-500" />
                <div>
                  <p className="overline text-gold-300">Monthly Insight Report</p>
                  <p className="mt-2 text-[0.8125rem] uppercase tracking-[0.18em] text-paper/50">
                    {currentReport.month} {currentReport.year}
                  </p>
                </div>
                <div className="h3 max-w-[24ch] text-paper">{currentReport.title}</div>
                <div className="text-small text-paper/50">{currentReport.edition}</div>
              </div>
            </a>
          </div>
        </div>

        {previousReports.length > 0 && (
          <div className="mt-20">
            <Overline>Previous editions</Overline>
            <ul className="mt-6 flex flex-col border-t border-line">
              {previousReports.map((report) => (
                <li key={report.slug} className="border-b border-line py-5">
                  <a
                    href="/reports/archive"
                    className="flex flex-wrap items-baseline justify-between gap-2"
                  >
                    <span className="h4 text-navy-900 hover:text-gold-600">
                      {report.month} {report.year}
                    </span>
                    <span className="text-small text-ink-faint">{report.edition}</span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Container>
    </div>
  );
}
