import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/auth/session";
import {
  getReportForLeads,
  listReportLeads,
  type ReportLeadSort,
} from "@/lib/admin/report-leads";
import {
  AdminPageHeader,
  AdminButton,
  AdminCard,
  AdminEmptyState,
  AdminBreadcrumbs,
} from "@/components/admin/ui";
import { ReportLeadsTable } from "@/components/admin/reports/report-leads-table";
import { ReportLeadsExport } from "@/components/admin/reports/report-leads-export";
import { AdminFilterBar } from "@/components/admin/admin-filter-bar";

export const dynamic = "force-dynamic";

export const metadata = {
  robots: { index: false, follow: false },
};

type Context = { params: Promise<{ id: string }> };
type SearchParams = Promise<{
  q?: string | string[];
  sort?: string;
  from?: string | string[];
  to?: string | string[];
  page?: string | string[];
} | undefined>;

const SORTS: { value: ReportLeadSort; label: string }[] = [
  { value: "date-desc", label: "Most recent" },
  { value: "date-asc", label: "Oldest first" },
  { value: "name-asc", label: "Name (A–Z)" },
  { value: "name-desc", label: "Name (Z–A)" },
];

export default async function AdminReportLeadsPage({
  params,
  searchParams,
}: {
  params: Context["params"];
  searchParams: SearchParams;
}) {
  await requirePermission("REPORT_VIEW");
  const { id } = await params;

  const report = await getReportForLeads(id);
  if (!report) notFound();

  const sp = await searchParams;
  const q = (Array.isArray(sp?.q) ? sp.q[0] : sp?.q) ?? "";
  const from = (Array.isArray(sp?.from) ? sp.from[0] : sp?.from) ?? "";
  const to = (Array.isArray(sp?.to) ? sp.to[0] : sp?.to) ?? "";
  const sort = SORTS.some((s) => s.value === sp?.sort) ? (sp!.sort as ReportLeadSort) : "date-desc";
  const page = Math.max(
    1,
    Number.parseInt((Array.isArray(sp?.page) ? sp.page![0] : sp?.page) ?? "1", 10) || 1,
  );

  const { leads, total, page: currentPage, pageSize } = await listReportLeads({
    reportId: id,
    q,
    sort,
    from,
    to,
    page,
  });

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const filtersActive = Boolean(q || from || to);

  return (
    <div className="mx-auto w-full max-w-6xl space-y-8">
      <AdminBreadcrumbs
        items={[
          { label: "Admin", href: "/admin" },
          { label: "Reports", href: "/admin/reports" },
          { label: report.title, href: `/admin/reports/${report.id}` },
          { label: "Leads" },
        ]}
      />

      <AdminPageHeader
        title={`Leads — ${report.title}`}
        description={`${total} download lead${total === 1 ? "" : "s"} recorded for this report.`}
        action={
          <div className="flex items-center gap-2">
            <ReportLeadsExport reportId={id} title={report.title} />
            <AdminButton href={`/admin/reports/${report.id}`} variant="secondary" size="sm">
              Back to editor
            </AdminButton>
          </div>
        }
      />

      {/* Search / sort / date range */}
      <AdminFilterBar
        searchPlaceholder="Search by name, email or organisation…"
        searchDefaultValue={q}
        selects={[
          {
            name: "sort",
            label: "Sort",
            defaultValue: sort,
            options: SORTS.map((s) => ({ value: s.value, label: s.label })),
          },
        ]}
        dateInputs={[
          { name: "from", label: "From", defaultValue: from },
          { name: "to", label: "To", defaultValue: to },
        ]}
      />

      <p className="text-xs text-ink-faint">
        {total} {total === 1 ? "lead" : "leads"}
      </p>

      {leads.length === 0 ? (
        <AdminEmptyState
          title={filtersActive ? "No leads match" : "No leads yet"}
          description={
            filtersActive
              ? "Try adjusting your search or date filters."
              : "Download leads will appear here when someone requests a premium report PDF."
          }
        />
      ) : (
        <AdminCard flush className="overflow-hidden">
          <ReportLeadsTable leads={leads} />
        </AdminCard>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <nav aria-label="Pagination" className="flex items-center justify-between border-t border-line pt-6 text-sm">
          <span className="text-xs text-ink-faint">
            Page {currentPage} of {totalPages}
          </span>
          <div className="flex gap-2">
            {currentPage > 1 && (
              <a
                href={`/admin/reports/${id}/leads?${qs({ q, sort, from, to, page: currentPage - 1 })}`}
                className="rounded-[var(--radius-blob)] border border-line bg-paper px-3 py-1.5 text-sm text-ink-soft transition-colors hover:border-navy-800 hover:text-navy-800"
              >
                ← Previous
              </a>
            )}
            {currentPage < totalPages && (
              <a
                href={`/admin/reports/${id}/leads?${qs({ q, sort, from, to, page: currentPage + 1 })}`}
                className="rounded-[var(--radius-blob)] border border-line bg-paper px-3 py-1.5 text-sm text-ink-soft transition-colors hover:border-navy-800 hover:text-navy-800"
              >
                Next →
              </a>
            )}
          </div>
        </nav>
      )}
    </div>
  );
}

function qs(params: Record<string, string | number | undefined>): string {
  const sp = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") sp.set(key, String(value));
  }
  return sp.toString();
}