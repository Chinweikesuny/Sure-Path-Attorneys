import { requirePermission } from "@/lib/auth/session";
import {
  getAuthorsForSelect,
  getCategoriesForSelect,
  getTagsForSelect,
} from "@/lib/admin/insights";
import {
  AdminPageHeader,
  AdminButton,
  AdminBreadcrumbs,
} from "@/components/admin/ui";
import { AdminCard } from "@/components/admin/ui/admin-card";
import { ArticleEditor } from "@/components/admin/insights/article-editor";

export const dynamic = "force-dynamic";

export const metadata = {
  robots: { index: false, follow: false },
};

export default async function AdminInsightsNewPage() {
  const current = await requirePermission("INSIGHT_CREATE");
  const [authors, categories, tags] = await Promise.all([
    getAuthorsForSelect(),
    getCategoriesForSelect(),
    getTagsForSelect(),
  ]);

  return (
    <div className="mx-auto w-full max-w-4xl space-y-8">
      <AdminBreadcrumbs
        items={[
          { label: "Admin", href: "/admin" },
          { label: "Insights", href: "/admin/insights" },
          { label: "New insight" },
        ]}
      />
      <AdminPageHeader
        title="Write an insight"
        description="Compose legal commentary in Markdown. You can save a draft now and publish later."
        action={
          <AdminButton href="/admin/insights" variant="secondary" size="sm">
            Back to list
          </AdminButton>
        }
      />

      <AdminCard className="p-5 sm:p-8">
        <ArticleEditor
          mode="create"
          authorOptions={authors}
          categoryOptions={categories}
          tagOptions={tags}
          role={current.admin.role}
        />
      </AdminCard>
    </div>
  );
}