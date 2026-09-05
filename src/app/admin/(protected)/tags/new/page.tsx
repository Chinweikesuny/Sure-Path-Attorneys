import { requirePermission } from "@/lib/auth/session";
import {
  AdminPageHeader,
  AdminButton,
  AdminBreadcrumbs,
} from "@/components/admin/ui";
import { AdminCard } from "@/components/admin/ui/admin-card";
import { TagEditor } from "@/components/admin/tags/tag-editor";

export const dynamic = "force-dynamic";

export const metadata = {
  robots: { index: false, follow: false },
};

export default async function AdminTagsNewPage() {
  await requirePermission("TAG_CREATE");

  return (
    <div className="mx-auto w-full max-w-4xl space-y-8">
      <AdminBreadcrumbs
        items={[
          { label: "Admin", href: "/admin" },
          { label: "Tags", href: "/admin/tags" },
          { label: "New tag" },
        ]}
      />
      <AdminPageHeader
        title="New Tag"
        description="Create a tag to group related Insights articles. Tags are chosen from the insight editor."
        action={
          <AdminButton href="/admin/tags" variant="secondary" size="sm">
            Back to list
          </AdminButton>
        }
      />

      <AdminCard className="p-5 sm:p-8">
        <TagEditor mode="create" />
      </AdminCard>
    </div>
  );
}