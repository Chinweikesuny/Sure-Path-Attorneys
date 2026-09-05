import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/auth/session";
import { getTagAdmin } from "@/lib/admin/tags";
import type { TagDraft } from "@/lib/admin/tag-form";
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

type Context = { params: Promise<{ id: string }> };
type SearchParams = Promise<{ created?: string } | undefined>;

function toDraft(tag: NonNullable<Awaited<ReturnType<typeof getTagAdmin>>>): TagDraft {
  return {
    id: tag.id,
    name: tag.name,
    slug: tag.slug,
  };
}

export default async function AdminTagsEditPage({
  params,
  searchParams,
}: {
  params: Context["params"];
  searchParams: SearchParams;
}) {
  await requirePermission("TAG_EDIT");
  const { id } = await params;
  const sp = await searchParams;
  const wasCreated = sp?.created === "1";

  const tag = await getTagAdmin(id);
  if (!tag) notFound();

  return (
    <div className="mx-auto w-full max-w-4xl space-y-8">
      <AdminBreadcrumbs
        items={[
          { label: "Admin", href: "/admin" },
          { label: "Tags", href: "/admin/tags" },
          { label: tag.name || "Untitled" },
        ]}
      />
      <AdminPageHeader
        title={tag.name || "Untitled"}
        description="Edit this tag. Tags render as display-only chips on public insight pages."
        action={
          <AdminButton href="/admin/tags" variant="secondary" size="sm">
            Back to list
          </AdminButton>
        }
      />

      {wasCreated && (
        <div role="status" className="rounded-[var(--radius-blob)] border border-emerald-700/30 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          Tag created. Assign it to insights from the insight editor.
        </div>
      )}

      <AdminCard className="p-5 sm:p-8">
        <TagEditor
          mode="edit"
          initial={toDraft(tag)}
        />
      </AdminCard>
    </div>
  );
}