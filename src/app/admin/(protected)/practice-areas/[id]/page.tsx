import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/auth/session";
import { getPracticeAreaAdmin } from "@/lib/admin/practice-areas";
import type { PracticeAreaDraft } from "@/lib/admin/practice-area-form";
import {
  AdminPageHeader,
  AdminButton,
  AdminBadge,
  AdminBreadcrumbs,
} from "@/components/admin/ui";
import { AdminCard } from "@/components/admin/ui/admin-card";
import { PracticeAreaEditor } from "@/components/admin/practice-areas/practice-area-editor";

export const dynamic = "force-dynamic";

export const metadata = {
  robots: { index: false, follow: false },
};

type Context = { params: Promise<{ id: string }> };
type SearchParams = Promise<{ created?: string } | undefined>;

function toDraft(area: NonNullable<Awaited<ReturnType<typeof getPracticeAreaAdmin>>>): PracticeAreaDraft {
  return {
    id: area.id,
    name: area.name,
    slug: area.slug,
    summary: area.summary,
    description: area.description,
    services: area.services,
    approach: area.approach,
    order: area.order,
    provisional: area.provisional,
    status: area.status,
    seoTitle: area.seoTitle,
    seoDescription: area.seoDescription,
  };
}

export default async function AdminPracticeAreasEditPage({
  params,
  searchParams,
}: {
  params: Context["params"];
  searchParams: SearchParams;
}) {
  const current = await requirePermission("PRACTICE_EDIT");
  const { id } = await params;
  const sp = await searchParams;
  const wasCreated = sp?.created === "1";

  const area = await getPracticeAreaAdmin(id);
  if (!area) notFound();

  return (
    <div className="mx-auto w-full max-w-4xl space-y-8">
      <AdminBreadcrumbs
        items={[
          { label: "Admin", href: "/admin" },
          { label: "Practice Areas", href: "/admin/practice-areas" },
          { label: area.name || "Untitled" },
        ]}
      />
      <AdminPageHeader
        title={area.name || "Untitled"}
        description="Edit this practice area. Changes are only reflected on the public site when the status is Published."
        action={
          <AdminButton href="/admin/practice-areas" variant="secondary" size="sm">
            Back to list
          </AdminButton>
        }
      />

      {wasCreated && (
        <div role="status" className="rounded-[var(--radius-blob)] border border-emerald-700/30 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          Practice area created.{" "}
          {area.status === "DRAFT"
            ? "It is saved as a draft and can be published now."
            : "It is live on the public site."}
        </div>
      )}

      <div className="flex items-center gap-2">
        <AdminBadge
          tone={area.status === "PUBLISHED" ? "success" : area.status === "DRAFT" ? "neutral" : "warning"}
        >
          {area.status === "PUBLISHED"
            ? "Published"
            : area.status === "DRAFT"
              ? "Draft"
              : "Archived"}
        </AdminBadge>
        {area.provisional && (
          <AdminBadge tone="warning">
            Provisional
          </AdminBadge>
        )}
        <AdminButton size="sm" variant="ghost" href={`/admin/practice-areas/preview/${area.slug}`} target="_blank" rel="noopener">
          Preview
        </AdminButton>
      </div>

      <AdminCard className="p-5 sm:p-8">
        <PracticeAreaEditor
          mode="edit"
          initial={toDraft(area)}
          role={current.admin.role}
        />
      </AdminCard>
    </div>
  );
}