import { requirePermission } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/rbac";
import type { PracticeAreaSort } from "@/lib/admin/practice-areas";
import { listPracticeAreas } from "@/lib/admin/practice-areas";
import {
  AdminPageHeader,
  AdminButton,
  AdminCard,
  AdminEmptyState,
} from "@/components/admin/ui";
import { PracticeAreasTable } from "@/components/admin/practice-areas/practice-areas-table";
import { AdminFilterBar } from "@/components/admin/admin-filter-bar";

export const dynamic = "force-dynamic";

export const metadata = {
  robots: { index: false, follow: false },
};

const SORTS: { value: PracticeAreaSort; label: string }[] = [
  { value: "updated-desc", label: "Recently updated" },
  { value: "updated-asc", label: "Least recently updated" },
  { value: "created-desc", label: "Recently created" },
  { value: "order-asc", label: "Display order" },
  { value: "name-asc", label: "Name (A–Z)" },
  { value: "name-desc", label: "Name (Z–A)" },
];

type SearchParams = Promise<{
  q?: string | string[];
  status?: string | string[];
  sort?: string;
  page?: string | string[];
} | undefined>;

export default async function AdminPracticeAreasPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const current = await requirePermission("PRACTICE_VIEW");
  const role = current.admin.role;
  const canCreate = hasPermission(role, "PRACTICE_CREATE");
  const canDelete = hasPermission(role, "PRACTICE_DELETE");
  const canPublish = hasPermission(role, "PRACTICE_PUBLISH");

  const params = await searchParams;
  const q = (Array.isArray(params?.q) ? params.q[0] : params?.q) ?? "";
  const statusRaw = (Array.isArray(params?.status) ? params.status[0] : params?.status) ?? "";
  const status =
    ["DRAFT", "PUBLISHED", "ARCHIVED"].includes(statusRaw)
      ? (statusRaw as "DRAFT" | "PUBLISHED" | "ARCHIVED")
      : undefined;
  const sort = SORTS.some((s) => s.value === params?.sort)
    ? (params!.sort as PracticeAreaSort)
    : "updated-desc";
  const page = Math.max(
    1,
    Number.parseInt((Array.isArray(params?.page) ? params.page![0] : params?.page) ?? "1", 10) || 1,
  );

  const { areas, total, page: currentPage, pageSize } = await listPracticeAreas({ q, status, sort, page });

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="mx-auto w-full max-w-6xl space-y-8">
      <AdminPageHeader
        title="Practice Areas"
        description="Author the firm's practice-area profiles, services and public ordering."
        action={
          canCreate ? (
            <AdminButton href="/admin/practice-areas/new" size="sm">
              <span aria-hidden="true">+</span> Add practice area
            </AdminButton>
          ) : undefined
        }
      />

      {/* Filter / sort */}
      <AdminFilterBar
        searchPlaceholder="Search by name, slug or summary…"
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
              { value: "ARCHIVED", label: "Archived" },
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
        {total} {total === 1 ? "practice area" : "practice areas"}
      </p>

      {areas.length === 0 ? (
        <AdminEmptyState
          title={q || status ? "No practice areas match" : "No practice areas yet"}
          description={
            q || status
              ? "Try adjusting your search or filters."
              : "Add the firm's practice areas, or run the seed script to load the provisional content."
          }
          action={
            canCreate ? (
              <AdminButton href="/admin/practice-areas/new">Add a practice area</AdminButton>
            ) : undefined
          }
        />
      ) : (
        <AdminCard flush className="overflow-hidden">
          <PracticeAreasTable areas={areas} canDelete={canDelete} canPublish={canPublish} />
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
                href={`/admin/practice-areas?${qs({ q, status, sort, page: currentPage - 1 })}`}
                className="rounded-[var(--radius-blob)] border border-line bg-paper px-3 py-1.5 text-sm text-ink-soft transition-colors hover:border-navy-800 hover:text-navy-800"
              >
                ← Previous
              </a>
            )}
            {currentPage < totalPages && (
              <a
                href={`/admin/practice-areas?${qs({ q, status, sort, page: currentPage + 1 })}`}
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