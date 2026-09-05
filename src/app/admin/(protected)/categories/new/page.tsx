import { requirePermission } from "@/lib/auth/session";
import {
  AdminPageHeader,
  AdminButton,
  AdminBreadcrumbs,
} from "@/components/admin/ui";
import { AdminCard } from "@/components/admin/ui/admin-card";
import { CategoryEditor } from "@/components/admin/categories/category-editor";

export const dynamic = "force-dynamic";

export const metadata = {
  robots: { index: false, follow: false },
};

export default async function AdminCategoriesNewPage() {
  await requirePermission("CATEGORY_CREATE");

  return (
    <div className="mx-auto w-full max-w-4xl space-y-8">
      <AdminBreadcrumbs
        items={[
          { label: "Admin", href: "/admin" },
          { label: "Categories", href: "/admin/categories" },
          { label: "New category" },
        ]}
      />
      <AdminPageHeader
        title="New Category"
        description="Create a category to classify Insights articles. Empty categories stay hidden from the public filter until an article is assigned."
        action={
          <AdminButton href="/admin/categories" variant="secondary" size="sm">
            Back to list
          </AdminButton>
        }
      />

      <AdminCard className="p-5 sm:p-8">
        <CategoryEditor mode="create" />
      </AdminCard>
    </div>
  );
}