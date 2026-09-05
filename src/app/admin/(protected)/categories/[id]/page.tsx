import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/auth/session";
import { getCategoryAdmin } from "@/lib/admin/categories";
import type { CategoryDraft } from "@/lib/admin/category-form";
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

type Context = { params: Promise<{ id: string }> };
type SearchParams = Promise<{ created?: string } | undefined>;

function toDraft(category: NonNullable<Awaited<ReturnType<typeof getCategoryAdmin>>>): CategoryDraft {
  return {
    id: category.id,
    name: category.name,
    slug: category.slug,
    order: category.order,
  };
}

export default async function AdminCategoriesEditPage({
  params,
  searchParams,
}: {
  params: Context["params"];
  searchParams: SearchParams;
}) {
  await requirePermission("CATEGORY_EDIT");
  const { id } = await params;
  const sp = await searchParams;
  const wasCreated = sp?.created === "1";

  const category = await getCategoryAdmin(id);
  if (!category) notFound();

  return (
    <div className="mx-auto w-full max-w-4xl space-y-8">
      <AdminBreadcrumbs
        items={[
          { label: "Admin", href: "/admin" },
          { label: "Categories", href: "/admin/categories" },
          { label: category.name || "Untitled" },
        ]}
      />
      <AdminPageHeader
        title={category.name || "Untitled"}
        description="Edit this category. Article URLs are based on article slugs, so changing a category slug does not affect published insight links."
        action={
          <AdminButton href="/admin/categories" variant="secondary" size="sm">
            Back to list
          </AdminButton>
        }
      />

      {wasCreated && (
        <div role="status" className="rounded-[var(--radius-blob)] border border-emerald-700/30 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          Category created. Assign it to insights from the insight editor; it appears in the public filter once an insight is published under it.
        </div>
      )}

      <AdminCard className="p-5 sm:p-8">
        <CategoryEditor
          mode="edit"
          initial={toDraft(category)}
        />
      </AdminCard>
    </div>
  );
}