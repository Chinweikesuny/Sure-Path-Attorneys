import { PageHeader } from "@/components/content/page-header";
import { Container } from "@/components/ui/container";
import { Overline } from "@/components/ui/overline";
import { Button } from "@/components/ui/button";
import { buildMetadata } from "@/lib/seo";
import { getCurrentReport, getPublishedReports } from "@/lib/queries/reports";

export const dynamic = "force-dynamic";

export const metadata = buildMetadata({
  title: "Monthly Insight Report",
  description:
    "The Monthly Insight Report from Sure Path Attorneys — the firm's publication on the themes and developments shaping Nigerian business.",
  path: "/reports",
});

function formatIssueLabel(report: { issueLabel: string; issueNumber: number | null; issueDate: Date | null }): string {
  const parts: string[] = [];
  if (report.issueNumber) parts.push(`Issue ${report.issueNumber}`);
  parts.push(report.issueLabel);
  if (report.issueDate) {
    parts.push(
      new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" }).format(report.issueDate),
    );
  }
  return parts.join(" · ");
}

export default async function ReportsPage() {
  const [current, published] = await Promise.all([
    getCurrentReport(),
    getPublishedReports(),
  ]);

  const previous = published.filter((report) => !current || report.id !== current.id);

  return (
    <div>
      <PageHeader
        overline="Monthly Insight Report"
        title="The firm's monthly publication."
        lead="A focused look at the themes and developments shaping Nigerian business — written by our lawyers and available to read online or as a PDF."
      >
        <p className="text-small text-ink-faint">
          Current editions are the firm&rsquo;s genuine publication and are replaced as new
          months are published.
        </p>
      </PageHeader>

      <Container className="py-[var(--spacing-section)]">
        {current ? (
          <div className="grid gap-12 lg:grid-cols-12">
            {/* Current edition */}
            <div className="lg:col-span-7">
              <Overline>Current edition</Overline>
              <p className="mt-3 text-[0.8125rem] uppercase tracking-[0.18em] text-ink-faint">
                {formatIssueLabel(current)}
              </p>
              <h2 className="h1 mt-3 text-navy-900">{current.title}</h2>
              <p className="mt-6 max-w-xl text-ink-soft">{current.summary}</p>
              <div className="mt-8 flex flex-wrap gap-4">
                <Button href={`/reports/${current.slug}`} variant="solid">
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
                href={`/reports/${current.slug}`}
                className="block"
                aria-label={`Read ${current.issueLabel} report`}
              >
                <div className="relative flex aspect-[4/5] flex-col justify-between overflow-hidden bg-navy-800 p-8">
                  <div aria-hidden="true" className="absolute inset-x-0 top-0 h-1 bg-gold-500" />
                  <div>
                    <p className="overline text-gold-300">Monthly Insight Report</p>
                    <p className="mt-2 text-[0.8125rem] uppercase tracking-[0.18em] text-paper/50">
                      {current.issueLabel}
                    </p>
                  </div>
                  <div className="h3 max-w-[24ch] text-paper">{current.title}</div>
                  <div className="text-small text-paper/50">{current.issueLabel}</div>
                </div>
              </a>
            </div>
          </div>
        ) : (
          <div className="rounded-[var(--radius-blob)] border border-line bg-sand p-8">
            <h2 className="h2 text-navy-900">No current edition yet</h2>
            <p className="mt-3 max-w-2xl text-[0.9375rem] text-ink-soft">
              The firm&rsquo;s first Monthly Insight Report will appear here once it is published.
            </p>
          </div>
        )}

        {previous.length > 0 && (
          <div className="mt-20">
            <Overline>Previous editions</Overline>
            <ul className="mt-6 flex flex-col border-t border-line">
              {previous.map((report) => (
                <li key={report.slug} className="border-b border-line py-5">
                  <a
                    href={`/reports/${report.slug}`}
                    className="flex flex-wrap items-baseline justify-between gap-2"
                  >
                    <span className="h4 text-navy-900 hover:text-gold-600">{report.issueLabel}</span>
                    <span className="text-small text-ink-faint">{report.title}</span>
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
