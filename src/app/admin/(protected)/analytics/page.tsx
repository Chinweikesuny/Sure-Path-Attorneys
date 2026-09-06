import { requirePermission } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/rbac";
import {
getAdminAnalytics,
  formatDurationMs,
  percentage,
} from "@/lib/admin/analytics";
import { ENQUIRY_STATUS_LABEL } from "@/lib/admin/enquiry-form";
import { APPLICATION_STATUS_OPTIONS } from "@/lib/admin/application-form";
import { NEWSLETTER_STATUS_LABEL } from "@/lib/admin/newsletter";
import {
  AdminPageHeader,
  AdminCard,
  AdminStat,
  AdminEmptyState,
} from "@/components/admin/ui";
import { AdminTable, AdminTableRow, AdminTableCell } from "@/components/admin/ui/admin-table";

export const dynamic = "force-dynamic";

export const metadata = {
  robots: { index: false, follow: false },
};

type Diligence<T> = Record<string, T>;

const APPLICATION_LABEL: Diligence<string> = Object.fromEntries(
  APPLICATION_STATUS_OPTIONS.map((option) => [option.value, option.label]),
);

function humanStatus(label: Diligence<string>, status: string): string {
  return label[status] ?? status.replace(/_/g, " ").toLowerCase();
}

function statusLabelFor(domain: "enquiry" | "application" | "subscriber", status: string): string {
  if (domain === "enquiry") return humanStatus(ENQUIRY_STATUS_LABEL as unknown as Diligence<string>, status);
  if (domain === "application") return humanStatus(APPLICATION_LABEL, status);
  return humanStatus(NEWSLETTER_STATUS_LABEL, status);
}

function percentageOf(point: { count: number }, whole: number): string {
  const value = percentage(point.count, whole);
  return value === null ? "—" : `${value}%`;
}

function MonthSeriesTable({ buckets }: { buckets: { bucket: string; count: number }[] }) {
  return (
    <AdminTable headers={["Month", "Count"]} caption="Monthly activity (trailing 12 months)">
      {buckets.map((point) => (
        <AdminTableRow key={point.bucket}>
          <AdminTableCell strong>{point.bucket}</AdminTableCell>
          <AdminTableCell>{point.count}</AdminTableCell>
        </AdminTableRow>
      ))}
    </AdminTable>
  );
}

export default async function AdminAnalyticsPage() {
  const current = await requirePermission("ENQUIRY_VIEW");

  const role = current.admin.role;
  const permissions = {
    enquiries: hasPermission(role, "ENQUIRY_VIEW"),
    applications: hasPermission(role, "CAREER_VIEW"),
    reports: hasPermission(role, "REPORT_VIEW"),
    newsletter: hasPermission(role, "NEWSLETTER_VIEW"),
  };

  const analytics = await getAdminAnalytics(permissions);
  const anyVisible = Object.values(permissions).some(Boolean);

  return (
    <div className="mx-auto w-full max-w-6xl space-y-8">
      <AdminPageHeader
        title="Analytics"
        description="Read-only lead-operations figures. Each section reflects exactly what your role can already view."
      />

      {!anyVisible ? (
        <AdminEmptyState
          title="No analytics available"
          description="Your current role does not grant access to any lead-operations domain."
        />
      ) : (
        <>
          {/* Headline metrics */}
          <section aria-label="Headline lead-operations metrics">
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              {analytics.enquiries ? (
                <>
                  <AdminStat
                    label="Open enquiries"
                    value={analytics.enquiries.open}
                    hint={`${analytics.enquiries.unassigned} unassigned`}
                  />
                  <AdminStat
                    label="Response rate"
                    value={
                      analytics.enquiries.responseRate === null
                        ? "—"
                        : `${analytics.enquiries.responseRate}%`
                    }
                  />
                  <AdminStat
                    label="Closure rate"
                    value={
                      analytics.enquiries.closureRate === null
                        ? "—"
                        : `${analytics.enquiries.closureRate}%`
                    }
                  />
                  <AdminStat
                    label="Avg handling"
                    value={
                      analytics.enquiries.avgHandlingMs === null
                        ? "—"
                        : formatDurationMs(analytics.enquiries.avgHandlingMs)
                    }
                  />
                </>
              ) : null}

              {analytics.applications ? (
                <>
                  <AdminStat
                    label="Applications"
                    value={analytics.applications.total}
                    hint={`${analytics.applications.pending} pending (submitted)`}
                  />
                  <AdminStat
                    label="Avg unresolved age"
                    value={
                      analytics.applications.unresolvedAgingMs === null
                        ? "—"
                        : formatDurationMs(analytics.applications.unresolvedAgingMs)
                    }
                  />
                </>
              ) : null}

              {analytics.reports ? (
                <>
                  <AdminStat
                    label="Report downloads"
                    value={analytics.reports.total}
                    hint={`${analytics.reports.uniqueEmails} unique emails`}
                  />
                </>
              ) : null}

              {analytics.newsletter ? (
                <AdminStat
                  label="Subscribers"
                  value={analytics.newsletter.total}
                  hint={`${analytics.newsletter.unsubscribeRate ?? 0}% unsubscribed`}
                />
              ) : null}
            </div>
          </section>

          {/* Enquiries */}
          {analytics.enquiries ? (
            <AdminCard
              title="Enquiries"
              description="Triage volume, workflow health and assignee workload."
            >
              <div className="grid gap-6 lg:grid-cols-2">
                <div>
                  <p className="mb-2 text-xs uppercase tracking-[var(--tracking-overline)] text-ink-faint">
                    Status distribution
                  </p>
                  <AdminTable headers={["Status", "Count", "Share"]} caption="Enquiry status distribution">
                    {analytics.enquiries.statusDistribution.map((point) => (
                      <AdminTableRow key={point.status}>
                        <AdminTableCell strong>{statusLabelFor("enquiry", point.status)}</AdminTableCell>
                        <AdminTableCell>{point.count}</AdminTableCell>
                        <AdminTableCell>{percentageOf(point, analytics.enquiries!.total)}</AdminTableCell>
                      </AdminTableRow>
                    ))}
                  </AdminTable>
                </div>
                <div>
                  <p className="mb-2 text-xs uppercase tracking-[var(--tracking-overline)] text-ink-faint">
                    Open enquiries by assignee
                  </p>
                  {analytics.enquiries.assigneeWorkload.length === 0 ? (
                    <p className="text-sm text-ink-faint">No open enquiries are assigned.</p>
                  ) : (
                    <AdminTable headers={["Assignee", "Open"]} caption="Open enquiries by assignee">
                      {analytics.enquiries.assigneeWorkload.map((point) => (
                        <AdminTableRow key={point.adminId ?? "unassigned"}>
                          <AdminTableCell strong>{point.adminName ?? "Unassigned"}</AdminTableCell>
                          <AdminTableCell>{point.count}</AdminTableCell>
                        </AdminTableRow>
                      ))}
                    </AdminTable>
                  )}
                </div>
              </div>
              <div className="mt-6">
                <p className="mb-2 text-xs uppercase tracking-[var(--tracking-overline)] text-ink-faint">
                  Submissions by month
                </p>
                <MonthSeriesTable buckets={analytics.enquiries.monthlySubmissions} />
              </div>
            </AdminCard>
          ) : null}

          {/* Applications */}
          {analytics.applications ? (
            <AdminCard
              title="Applications"
              description="Application volume by pipeline stage and role."
            >
              <div className="grid gap-6 lg:grid-cols-2">
                <div>
                  <p className="mb-2 text-xs uppercase tracking-[var(--tracking-overline)] text-ink-faint">
                    Status distribution
                  </p>
                  <AdminTable headers={["Status", "Count", "Share"]} caption="Application status distribution">
                    {analytics.applications.statusDistribution.map((point) => (
                      <AdminTableRow key={point.status}>
                        <AdminTableCell strong>{statusLabelFor("application", point.status)}</AdminTableCell>
                        <AdminTableCell>{point.count}</AdminTableCell>
                        <AdminTableCell>{percentageOf(point, analytics.applications!.total)}</AdminTableCell>
                      </AdminTableRow>
                    ))}
                  </AdminTable>
                </div>
                <div>
                  <p className="mb-2 text-xs uppercase tracking-[var(--tracking-overline)] text-ink-faint">
                    Per role
                  </p>
                  {analytics.applications.perJob.length === 0 ? (
                    <p className="text-sm text-ink-faint">No applications recorded yet.</p>
                  ) : (
                    <AdminTable headers={["Role", "Count"]} caption="Applications per role">
                      {analytics.applications.perJob.map((point) => (
                        <AdminTableRow key={point.jobId}>
                          <AdminTableCell strong>{point.jobTitle}</AdminTableCell>
                          <AdminTableCell>{point.count}</AdminTableCell>
                        </AdminTableRow>
                      ))}
                    </AdminTable>
                  )}
                </div>
              </div>
              <div className="mt-6">
                <p className="mb-2 text-xs uppercase tracking-[var(--tracking-overline)] text-ink-faint">
                  Submissions by month
                </p>
                <MonthSeriesTable buckets={analytics.applications.monthlySubmissions} />
              </div>
            </AdminCard>
          ) : null}

          {/* Report leads */}
          {analytics.reports ? (
            <AdminCard
              title="Report leads"
              description="Premium PDF download volume by report."
            >
              {analytics.reports.reportDistribution.length === 0 ? (
                <p className="text-sm text-ink-faint">No download leads recorded yet.</p>
              ) : (
                <AdminTable headers={["Report", "Downloads", "Share"]} caption="Report download leads by report">
                  {analytics.reports.reportDistribution.map((point) => (
                    <AdminTableRow key={point.reportId}>
                      <AdminTableCell strong>{point.reportTitle}</AdminTableCell>
                      <AdminTableCell>{point.count}</AdminTableCell>
                      <AdminTableCell>{percentageOf(point, analytics.reports!.total)}</AdminTableCell>
                    </AdminTableRow>
                  ))}
                </AdminTable>
              )}
              <div className="mt-6">
                <p className="mb-2 text-xs uppercase tracking-[var(--tracking-overline)] text-ink-faint">
                  Downloads by month
                </p>
                <MonthSeriesTable buckets={analytics.reports.monthlyDownloads} />
              </div>
            </AdminCard>
          ) : null}

          {/* Newsletter */}
          {analytics.newsletter ? (
            <AdminCard
              title="Newsletter"
              description="Subscriber volume and opt-out health."
            >
              <AdminTable headers={["Status", "Count", "Share"]} caption="Subscriber status distribution">
                {analytics.newsletter.statusDistribution.map((point) => (
                  <AdminTableRow key={point.status}>
                    <AdminTableCell strong>{statusLabelFor("subscriber", point.status)}</AdminTableCell>
                    <AdminTableCell>{point.count}</AdminTableCell>
                    <AdminTableCell>{percentageOf(point, analytics.newsletter!.total)}</AdminTableCell>
                  </AdminTableRow>
                ))}
              </AdminTable>
              <div className="mt-6">
                <p className="mb-2 text-xs uppercase tracking-[var(--tracking-overline)] text-ink-faint">
                  New subscribers by month
                </p>
                <MonthSeriesTable buckets={analytics.newsletter.monthlyGrowth} />
              </div>
            </AdminCard>
          ) : null}

          <p className="text-xs text-ink-faint">
            Monthly series shown in the charts cover the trailing 12 calendar months
            (including months with no activity). All figures are derived read-only
            from existing records.
          </p>
        </>
      )}
    </div>
  );
}