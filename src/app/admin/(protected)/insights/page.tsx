import { requirePermission } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/rbac";
import {
  listArticles,
  getCategoriesForFilter,
  type ArticleSort,
  type ArticleListItem,
} from "@/lib/admin/insights";
import {
  AdminPageHeader,
  AdminButton,
  AdminCard,
  AdminEmptyState,
} from "@/components/admin/ui";
import { InsightsTable } from "@/components/admin/insights/insights-table";
import { AdminFilterBar } from "@/components/admin/admin-filter-bar";

export const dynamic = "force-dynamic";

export const metadata = {
  robots: { index: false, follow: false },
};

const SORTS: { value: ArticleSort; label: string }[] = [
  { value: "updated-desc", label: "Recently updated" },
  { value: "updated-asc", label: "Least recently updated" },
  { value: "created-desc", label: "Recently created" },
  { value: "title-asc", label: "Title (A–Z)" },
  { value: "title-desc", label: "Title (Z–A)" },
  { value: "published-desc", label: "Most recently published" },
];

type SearchParams = Promise<{
  q?: string | string[];
  status?: string | string[];
  category?: string | string[];
  sort?: string;
  page?: string | string[];
} | undefined>;

export default async function AdminInsightsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const current = await requirePermission("INSIGHT_VIEW");
  const role = current.admin.role;
  const canCreate = hasPermission(role, "INSIGHT_CREATE");
  const canDelete = hasPermission(role, "INSIGHT_DELETE");
  const canPublish = hasPermission(role, "INSIGHT_PUBLISH");

  const params = await searchParams;
  const q = (Array.isArray(params?.q) ? params.q[0] : params?.q) ?? "";
  const statusRaw = (Array.isArray(params?.status) ? params.status[0] : params?.status) ?? "";
  const status =
    ["DRAFT", "PUBLISHED", "ARCHIVED"].includes(statusRaw)
      ? (statusRaw as "DRAFT" | "PUBLISHED" | "ARCHIVED")
      : undefined;
  const categoryId = (Array.isArray(params?.category) ? params.category[0] : params?.category) ?? "";
  const sort = SORTS.some((s) => s.value === params?.sort)
    ? (params!.sort as ArticleSort)
    : "updated-desc";
  const page = Math.max(
    1,
    Number.parseInt((Array.isArray(params?.page) ? params.page![0] : params?.page) ?? "1", 10) || 1,
  );

  const [categories, { articles, total, page: currentPage, pageSize }] = await Promise.all([
    getCategoriesForFilter(),
    listArticles({ q, status, categoryId: categoryId || undefined, sort, page }),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="mx-auto w-full max-w-6xl space-y-8">
      <AdminPageHeader
        title="Insights"
        description="Draft, edit and publish legal commentary and analysis, organised by category and tag."
        action={
          canCreate ? (
            <AdminButton href="/admin/insights/new" size="sm">
              <span aria-hidden="true">+</span> New insight
            </AdminButton>
          ) : undefined
        }
      />

      {/* Filter / sort */}
      <AdminFilterBar
        searchPlaceholder="Search by title, slug, excerpt or author…"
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
            name: "category",
            label: "Category",
            defaultValue: categoryId,
            options: [
              { value: "", label: "All categories" },
              ...categories.map((c) => ({ value: c.id, label: c.name })),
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
        {total} {total === 1 ? "insight" : "insights"}
      </p>

      {articles.length === 0 ? (
        <AdminEmptyState
          title={q || status || categoryId ? "No insights match" : "No insights yet"}
          description={
            q || status || categoryId
              ? "Try adjusting your search or filters."
              : "Write your first insight to populate the public Insights journal."
          }
          action={canCreate ? <AdminButton href="/admin/insights/new">Write an insight</AdminButton> : undefined}
        />
      ) : (
        <AdminCard flush className="overflow-hidden">
          <InsightsTable
            articles={articles as ArticleListItem[]}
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
                href={`/admin/insights?${qs({ q, status, category: categoryId, sort, page: currentPage - 1 })}`}
                className="rounded-[var(--radius-blob)] border border-line bg-paper px-3 py-1.5 text-sm text-ink-soft transition-colors hover:border-navy-800 hover:text-navy-800"
              >
                ← Previous
              </a>
            )}
            {currentPage < totalPages && (
              <a
                href={`/admin/insights?${qs({ q, status, category: categoryId, sort, page: currentPage + 1 })}`}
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