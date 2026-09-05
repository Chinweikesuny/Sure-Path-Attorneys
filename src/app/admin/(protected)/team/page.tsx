import { requirePermission } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/rbac";
import { listTeamMembers, type TeamSort } from "@/lib/admin/team";
import {
  AdminPageHeader,
  AdminButton,
  AdminCard,
  AdminEmptyState,
} from "@/components/admin/ui";
import { TeamTable } from "@/components/admin/team/team-table";
import { AdminFilterBar } from "@/components/admin/admin-filter-bar";

export const dynamic = "force-dynamic";

export const metadata = {
  robots: { index: false, follow: false },
};

const SORTS: { value: TeamSort; label: string }[] = [
  { value: "updated-desc", label: "Recently updated" },
  { value: "updated-asc", label: "Least recently updated" },
  { value: "name-asc", label: "Name (A–Z)" },
  { value: "name-desc", label: "Name (Z–A)" },
  { value: "order-asc", label: "Display order" },
  { value: "created-desc", label: "Recently created" },
];

type SearchParams = Promise<{
  q?: string | string[];
  status?: string | string[];
  sort?: string;
  page?: string | string[];
} | undefined>;

export default async function AdminTeamPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const current = await requirePermission("TEAM_VIEW");
  const role = current.admin.role;
  const canCreate = hasPermission(role, "TEAM_CREATE");
  const canDelete = hasPermission(role, "TEAM_DELETE");
  const canPublish = hasPermission(role, "TEAM_PUBLISH");

  const params = await searchParams;
  const q = (Array.isArray(params?.q) ? params.q[0] : params?.q) ?? "";
  const statusRaw = (Array.isArray(params?.status) ? params.status[0] : params?.status) ?? "";
  const status = ["DRAFT", "PUBLISHED", "ARCHIVED"].includes(statusRaw) ? (statusRaw as "DRAFT" | "PUBLISHED" | "ARCHIVED") : undefined;
  const sort = SORTS.some((s) => s.value === params?.sort) ? (params!.sort as TeamSort) : "updated-desc";
  const page = Math.max(1, Number.parseInt((Array.isArray(params?.page) ? params.page![0] : params?.page) ?? "1", 10) || 1);

  const { members, total, page: currentPage, pageSize } = await listTeamMembers({ q, status, sort, page });

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="mx-auto w-full max-w-6xl space-y-8">
      <AdminPageHeader
        title="Our People"
        description="Manage the firm's team directory — profiles, biographies, credentials and publication status."
        action={
          canCreate ? (
            <AdminButton href="/admin/team/new" size="sm">
              <span aria-hidden="true">+</span> Add team member
            </AdminButton>
          ) : undefined
        }
      />

      {/* Filter / sort */}
      <AdminFilterBar
        searchPlaceholder="Search by name, role or email…"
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
        {total} {total === 1 ? "member" : "members"}
      </p>

      {members.length === 0 ? (
        <AdminEmptyState
          title={q || status ? "No members match" : "No team members yet"}
          description={
            q || status
              ? "Try adjusting your search or filters."
              : "Add your first team member to populate the public Our People page."
          }
          action={canCreate ? <AdminButton href="/admin/team/new">Add team member</AdminButton> : undefined}
        />
      ) : (
        <AdminCard flush className="overflow-hidden">
          <TeamTable
            members={members.map(({ practiceAreas, ...rest }) => ({
              ...rest,
              practiceAreaNames: practiceAreas.map((a) => a.name),
            }))}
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
                href={`/admin/team?${qs({ q, status, sort, page: currentPage - 1 })}`}
                className="rounded-[var(--radius-blob)] border border-line bg-paper px-3 py-1.5 text-sm text-ink-soft transition-colors hover:border-navy-800 hover:text-navy-800"
              >
                ← Previous
              </a>
            )}
            {currentPage < totalPages && (
              <a
                href={`/admin/team?${qs({ q, status, sort, page: currentPage + 1 })}`}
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