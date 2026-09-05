import { PageHeader } from "@/components/content/page-header";
import { Container } from "@/components/ui/container";
import { Overline } from "@/components/ui/overline";
import { buildMetadata } from "@/lib/seo";
import { getCurrentReport, getPreviousReports } from "@/lib/queries/reports";

export const dynamic = "force-dynamic";

export const metadata = buildMetadata({
  title: "Report Archive",
  description:
    "Previous editions of the Monthly Insight Report from Sure Path Attorneys.",
  path: "/reports/archive",
});

function formatIssue(report: { issueLabel: string; issueNumber: number | null; issueDate: Date | null }): string {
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

export default async function ArchivePage() {
  const [current, previous] = await Promise.all([
    getCurrentReport(),
    getPreviousReports(),
  ]);

  return (
    <div>
      <PageHeader
        overline="Monthly Insight Report"
        title="Archive"
        lead="Previous editions of the firm's monthly publication."
        crumbs={[{ label: "Reports", href: "/reports" }, { label: "Archive" }]}
      />

      <Container className="py-[var(--spacing-section)]">
        {/* Current edition pinned first */}
        {current && (
          <div className="border border-line bg-sand p-8">
            <Overline>Current edition</Overline>
            <h2 className="h2 mt-4 text-navy-900">{current.title}</h2>
            <p className="mt-3 max-w-2xl text-[0.9375rem] text-ink-soft">
              {current.summary}
            </p>
            <a
              href={`/reports/${current.slug}`}
              className="mt-5 inline-block text-[0.8125rem] font-medium uppercase tracking-[0.14em] text-gold-600 hover:text-gold-500"
            >
              Read the current edition →
            </a>
          </div>
        )}

        <div className="mt-14">
          <Overline>Previous editions</Overline>
          <ul className="mt-6 flex flex-col border-t border-line">
            {previous.length === 0 ? (
              <li className="border-b border-line py-6 text-[0.9375rem] text-ink-faint">
                Previous editions will appear here as they are published.
              </li>
            ) : (
              previous.map((report) => (
                <li
                  key={report.slug}
                  className="flex flex-col gap-2 border-b border-line py-6 sm:flex-row sm:items-baseline sm:justify-between"
                >
                  <div>
                    <h3 className="h3 text-navy-900">{formatIssue(report)}</h3>
                    <p className="mt-1 text-[0.9375rem] text-ink-soft">
                      <a href={`/reports/${report.slug}`} className="hover:text-navy-800">
                        {report.title}
                      </a>
                    </p>
                  </div>
                  <span className="shrink-0 text-small text-ink-faint">{report.issueLabel}</span>
                </li>
              ))
            )}
          </ul>
        </div>
      </Container>
    </div>
  );
}
