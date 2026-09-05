import { requirePermission } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/rbac";
import { listCategories } from "@/lib/admin/categories";
import {
  AdminPageHeader,
  AdminButton,
  AdminCard,
  AdminEmptyState,
} from "@/components/admin/ui";
import { CategoriesTable } from "@/components/admin/categories/categories-table";
import { AdminFilterBar } from "@/components/admin/admin-filter-bar";

export const dynamic = "force-dynamic";

export const metadata = {
  robots: { index: false, follow: false },
};

type SearchParams = Promise<{ q?: string | string[] } | undefined>;

export default async function AdminCategoriesPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const current = await requirePermission("CATEGORY_VIEW");
  const role = current.admin.role;
  const canCreate = hasPermission(role, "CATEGORY_CREATE");
  const canReorder = hasPermission(role, "CATEGORY_REORDER");
  const canDelete = hasPermission(role, "CATEGORY_DELETE");

  const params = await searchParams;
  const q = (Array.isArray(params?.q) ? params.q[0] : params?.q) ?? "";

  const categories = await listCategories({ q });

  return (
    <div className="mx-auto w-full max-w-6xl space-y-8">
      <AdminPageHeader
        title="Categories"
        description="Manage the Insight categories shown in the public insights filter. Categories are assigned when writing or editing an insight."
        action={
          canCreate ? (
            <AdminButton href="/admin/categories/new" size="sm">
              <span aria-hidden="true">+</span> New Category
            </AdminButton>
          ) : undefined
        }
      />

      {/* Search */}
      <AdminFilterBar
        searchPlaceholder="Search by name or slug…"
        searchDefaultValue={q}
      />

      {/* Result count */}
      <p className="text-xs text-ink-faint">
        {categories.length} {categories.length === 1 ? "category" : "categories"}
      </p>

      {categories.length === 0 ? (
        <AdminEmptyState
          title={q ? "No categories match" : "No categories yet"}
          description={
            q
              ? "Try adjusting your search."
              : "Create categories to classify Insights articles and drive the public category filter."
          }
          action={
            canCreate ? (
              <AdminButton href="/admin/categories/new">Create a category</AdminButton>
            ) : undefined
          }
        />
      ) : (
        <AdminCard flush className="overflow-hidden">
          <CategoriesTable categories={categories} canReorder={canReorder} canDelete={canDelete} />
        </AdminCard>
      )}
    </div>
  );
}