import { PageHeader } from "@/components/content/page-header";
import { Container } from "@/components/ui/container";
import { Overline } from "@/components/ui/overline";
import { buildMetadata } from "@/lib/seo";
import { currentReport, previousReports } from "@/content/reports";

export const metadata = buildMetadata({
  title: "Report Archive",
  description:
    "Previous editions of the Monthly Insight Report from Sure Path Attorneys.",
  path: "/reports/archive",
});

export default function ArchivePage() {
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
        <div className="border border-line bg-sand p-8">
          <Overline>Current edition</Overline>
          <h2 className="h2 mt-4 text-navy-900">{currentReport.title}</h2>
          <p className="mt-3 max-w-2xl text-[0.9375rem] text-ink-soft">
            {currentReport.executiveSummary}
          </p>
          <a
            href="/reports/current"
            className="mt-5 inline-block text-[0.8125rem] font-medium uppercase tracking-[0.14em] text-gold-600 hover:text-gold-500"
          >
            Read the current edition →
          </a>
        </div>

        <div className="mt-14">
          <Overline>Previous editions</Overline>
          <ul className="mt-6 flex flex-col border-t border-line">
            {previousReports.length === 0 ? (
              <li className="border-b border-line py-6 text-[0.9375rem] text-ink-faint">
                Previous editions will appear here as they are published.
              </li>
            ) : (
              previousReports.map((report) => (
                <li
                  key={report.slug}
                  className="flex flex-col gap-2 border-b border-line py-6 sm:flex-row sm:items-baseline sm:justify-between"
                >
                  <div>
                    <h3 className="h3 text-navy-900">
                      {report.month} {report.year}
                    </h3>
                    <p className="mt-1 text-[0.9375rem] text-ink-soft">
                      {report.title} — {report.edition}
                    </p>
                  </div>
                  <span className="shrink-0 text-small text-ink-faint">{report.publishedAt}</span>
                </li>
              ))
            )}
          </ul>
        </div>
      </Container>
    </div>
  );
}
