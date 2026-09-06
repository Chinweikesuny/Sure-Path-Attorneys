import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/auth/session";
import { listApplications } from "@/lib/admin/applications";
import { getJobAdmin } from "@/lib/admin/careers";
import {
  AdminPageHeader,
  AdminButton,
  AdminCard,
  AdminEmptyState,
  AdminBreadcrumbs,
} from "@/components/admin/ui";
import { ApplicationsTable } from "@/components/admin/careers/applications-table";
import { AdminFilterBar } from "@/components/admin/admin-filter-bar";

export const dynamic = "force-dynamic";

export const metadata = {
  robots: { index: false, follow: false },
};

type Context = { params: Promise<{ id: string }> };
type SearchParams = Promise<{
  status?: string | string[];
  sort?: string;
  page?: string | string[];
  q?: string;
} | undefined>;

const SORTS = [
  { value: "date-desc", label: "Most recent" },
  { value: "date-asc", label: "Oldest first" },
  { value: "name-asc", label: "Name (A–Z)" },
  { value: "name-desc", label: "Name (Z–A)" },
] as const;

export default async function AdminJobApplicationsPage({
  params,
  searchParams,
}: {
  params: Context["params"];
  searchParams: SearchParams;
}) {
  const current = await requirePermission("CAREER_VIEW");
  const { id } = await params;

  const job = await getJobAdmin(id);
  if (!job) notFound();

  const sp = await searchParams;
  const statusRaw = (Array.isArray(sp?.status) ? sp.status[0] : sp?.status) ?? "";
  const status = [
    "SUBMITTED", "UNDER_REVIEW", "SHORTLISTED", "INTERVIEW", "OFFERED", "REJECTED", "WITHDRAWN",
  ].includes(statusRaw) ? statusRaw : undefined;
  const sort = SORTS.some((s) => s.value === sp?.sort) ? sp!.sort : "date-desc";
  const page = Math.max(
    1,
    Number.parseInt((Array.isArray(sp?.page) ? sp.page![0] : sp?.page) ?? "1", 10) || 1,
  );
  const q = (Array.isArray(sp?.q) ? sp.q[0] : sp?.q ?? "").trim();

  const { applications, total, page: currentPage, pageSize } = await listApplications({
    jobId: id,
    status: status as "SUBMITTED" | "UNDER_REVIEW" | "SHORTLISTED" | "INTERVIEW" | "OFFERED" | "REJECTED" | "WITHDRAWN" | undefined,
    sort: sort as "date-desc",
    page,
    q: q || undefined,
  });

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="mx-auto w-full max-w-6xl space-y-8">
      <AdminBreadcrumbs
        items={[
          { label: "Admin", href: "/admin" },
          { label: "Careers", href: "/admin/careers" },
          { label: job.title, href: `/admin/careers/${id}` },
          { label: "Applications" },
        ]}
      />

      <AdminPageHeader
        title={`Applications — ${job.title}`}
        description={`${total} application${total === 1 ? "" : "s"} received for this position.`}
        action={
          <AdminButton href={`/admin/careers/${id}`} variant="secondary" size="sm">
            Back to editor
          </AdminButton>
        }
      />

      {/* Filter */}
      <AdminFilterBar
        searchPlaceholder="Search name or email"
        searchDefaultValue={q}
        selects={[
          {
            name: "status",
            label: "Status",
            defaultValue: status ?? "",
            options: [
              { value: "", label: "All statuses" },
              { value: "SUBMITTED", label: "Submitted" },
              { value: "UNDER_REVIEW", label: "Under Review" },
              { value: "SHORTLISTED", label: "Shortlisted" },
              { value: "INTERVIEW", label: "Interview" },
              { value: "OFFERED", label: "Offered" },
              { value: "REJECTED", label: "Rejected" },
              { value: "WITHDRAWN", label: "Withdrawn" },
            ],
          },
          {
            name: "sort",
            label: "Sort",
            defaultValue: sort ?? "date-desc",
            options: SORTS.map((s) => ({ value: s.value, label: s.label })),
          },
        ]}
      />

      <p className="text-xs text-ink-faint">
        {total} {total === 1 ? "application" : "applications"}
      </p>

      {applications.length === 0 ? (
        <AdminEmptyState
          title={q ? "No applications match" : status ? "No applications match" : "No applications yet"}
          description={
            q
              ? "Try adjusting your search term or clearing the filters."
              : status
                ? "Try adjusting your status filter."
                : "Applications will appear here once candidates apply for this position."
          }
        />
      ) : (
        <AdminCard flush className="overflow-hidden">
          <ApplicationsTable applications={applications} />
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
                href={`/admin/careers/${id}/applications?${qs({ q, status, sort, page: currentPage - 1 })}`}
                className="rounded-[var(--radius-blob)] border border-line bg-paper px-3 py-1.5 text-sm text-ink-soft transition-colors hover:border-navy-800 hover:text-navy-800"
              >
                ← Previous
              </a>
            )}
            {currentPage < totalPages && (
              <a
                href={`/admin/careers/${id}/applications?${qs({ q, status, sort, page: currentPage + 1 })}`}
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
