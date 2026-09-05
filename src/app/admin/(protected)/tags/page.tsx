import { requirePermission } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/rbac";
import { listTags } from "@/lib/admin/tags";
import {
  AdminPageHeader,
  AdminButton,
  AdminCard,
  AdminEmptyState,
} from "@/components/admin/ui";
import { TagsTable } from "@/components/admin/tags/tags-table";
import { AdminFilterBar } from "@/components/admin/admin-filter-bar";

export const dynamic = "force-dynamic";

export const metadata = {
  robots: { index: false, follow: false },
};

type SearchParams = Promise<{ q?: string | string[] } | undefined>;

export default async function AdminTagsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const current = await requirePermission("TAG_VIEW");
  const role = current.admin.role;
  const canCreate = hasPermission(role, "TAG_CREATE");
  const canDelete = hasPermission(role, "TAG_DELETE");

  const params = await searchParams;
  const q = (Array.isArray(params?.q) ? params.q[0] : params?.q) ?? "";

  const tags = await listTags({ q });

  return (
    <div className="mx-auto w-full max-w-6xl space-y-8">
      <AdminPageHeader
        title="Tags"
        description="Manage the Insight tags that group related commentary. Tags are picked when writing or editing an insight."
        action={
          canCreate ? (
            <AdminButton href="/admin/tags/new" size="sm">
              <span aria-hidden="true">+</span> New Tag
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
        {tags.length} {tags.length === 1 ? "tag" : "tags"}
      </p>

      {tags.length === 0 ? (
        <AdminEmptyState
          title={q ? "No tags match" : "No tags yet"}
          description={
            q
              ? "Try adjusting your search."
              : "Create tags that can then be assigned to Insights articles from the insight editor."
          }
          action={
            canCreate ? (
              <AdminButton href="/admin/tags/new">Create a tag</AdminButton>
            ) : undefined
          }
        />
      ) : (
        <AdminCard flush className="overflow-hidden">
          <TagsTable tags={tags} canDelete={canDelete} />
        </AdminCard>
      )}
    </div>
  );
}