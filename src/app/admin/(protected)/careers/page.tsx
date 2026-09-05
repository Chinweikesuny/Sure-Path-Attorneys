import { requirePermission } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/rbac";
import {
  listJobs,
  type JobSort,
  type JobListItem,
} from "@/lib/admin/careers";
import {
  AdminPageHeader,
  AdminButton,
  AdminCard,
  AdminEmptyState,
} from "@/components/admin/ui";
import { CareersTable } from "@/components/admin/careers/careers-table";
import { AdminFilterBar } from "@/components/admin/admin-filter-bar";

export const dynamic = "force-dynamic";

export const metadata = {
  robots: { index: false, follow: false },
};

const SORTS: { value: JobSort; label: string }[] = [
  { value: "updated-desc", label: "Recently updated" },
  { value: "updated-asc", label: "Least recently updated" },
  { value: "created-desc", label: "Recently created" },
  { value: "title-asc", label: "Title (A–Z)" },
  { value: "title-desc", label: "Title (Z–A)" },
  { value: "published-desc", label: "Most recently published" },
];

const JOB_TYPES = [
  { value: "FULL_TIME", label: "Full-time" },
  { value: "PART_TIME", label: "Part-time" },
  { value: "CONTRACT", label: "Contract" },
  { value: "INTERNSHIP", label: "Internship" },
];

type SearchParams = Promise<{
  q?: string | string[];
  status?: string | string[];
  type?: string | string[];
  sort?: string;
  page?: string | string[];
} | undefined>;

export default async function AdminCareersPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const current = await requirePermission("CAREER_VIEW");
  const role = current.admin.role;
  const canCreate = hasPermission(role, "CAREER_CREATE");
  const canDelete = hasPermission(role, "CAREER_DELETE");
  const canPublish = hasPermission(role, "CAREER_PUBLISH");

  const params = await searchParams;
  const q = (Array.isArray(params?.q) ? params.q[0] : params?.q) ?? "";
  const statusRaw = (Array.isArray(params?.status) ? params.status[0] : params?.status) ?? "";
  const status =
    ["DRAFT", "PUBLISHED", "CLOSED", "ARCHIVED"].includes(statusRaw)
      ? (statusRaw as "DRAFT" | "PUBLISHED" | "CLOSED" | "ARCHIVED")
      : undefined;
  const typeRaw = (Array.isArray(params?.type) ? params.type[0] : params?.type) ?? "";
  const type = JOB_TYPES.some((t) => t.value === typeRaw) ? typeRaw : undefined;
  const sort = SORTS.some((s) => s.value === params?.sort)
    ? (params!.sort as JobSort)
    : "updated-desc";
  const page = Math.max(
    1,
    Number.parseInt((Array.isArray(params?.page) ? params.page![0] : params?.page) ?? "1", 10) || 1,
  );

  const { jobs, total, page: currentPage, pageSize } = await listJobs({
    q,
    status,
    type,
    sort,
    page,
  });

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="mx-auto w-full max-w-6xl space-y-8">
      <AdminPageHeader
        title="Careers"
        description="Manage vacancies, review applications and control publication status for recruitment listings."
        action={
          canCreate ? (
            <AdminButton href="/admin/careers/new" size="sm">
              <span aria-hidden="true">+</span> New vacancy
            </AdminButton>
          ) : undefined
        }
      />

      {/* Filter / sort */}
      <AdminFilterBar
        searchPlaceholder="Search by title, slug, department or location…"
        searchDefaultValue={q}
        selects={[
          {
            name: "status",
            label: "Status",
            defaultValue: status ?? "",
            options: [
              { value: "", label: "All statuses" },
              { value: "DRAFT", label: "Draft" },
              { value: "PUBLISHED", label: "Published" },
              { value: "CLOSED", label: "Closed" },
              { value: "ARCHIVED", label: "Archived" },
            ],
          },
          {
            name: "type",
            label: "Type",
            defaultValue: type ?? "",
            options: [
              { value: "", label: "All types" },
              ...JOB_TYPES.map((t) => ({ value: t.value, label: t.label })),
            ],
          },
          {
            name: "sort",
            label: "Sort",
            defaultValue: sort,
            options: SORTS.map((s) => ({ value: s.value, label: s.label })),
          },
        ]}
      />

      {/* Result count */}
      <p className="text-xs text-ink-faint">
        {total} {total === 1 ? "vacancy" : "vacancies"}
      </p>

      {jobs.length === 0 ? (
        <AdminEmptyState
          title={q || status || type ? "No vacancies match" : "No vacancies yet"}
          description={
            q || status || type
              ? "Try adjusting your search or filters."
              : "Create your first vacancy to start recruiting."
          }
          action={canCreate ? <AdminButton href="/admin/careers/new">Add a vacancy</AdminButton> : undefined}
        />
      ) : (
        <AdminCard flush className="overflow-hidden">
          <CareersTable
            jobs={jobs as JobListItem[]}
            canDelete={canDelete}
            canPublish={canPublish}
          />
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
                href={`/admin/careers?${qs({ q, status, type, sort, page: currentPage - 1 })}`}
                className="rounded-[var(--radius-blob)] border border-line bg-paper px-3 py-1.5 text-sm text-ink-soft transition-colors hover:border-navy-800 hover:text-navy-800"
              >
                ← Previous
              </a>
            )}
            {currentPage < totalPages && (
              <a
                href={`/admin/careers?${qs({ q, status, type, sort, page: currentPage + 1 })}`}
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
