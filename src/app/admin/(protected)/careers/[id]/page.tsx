import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/auth/session";
import { getJobAdmin } from "@/lib/admin/careers";
import type { JobDraft } from "@/lib/admin/job-form";
import {
  AdminPageHeader,
  AdminButton,
  AdminBadge,
  AdminBreadcrumbs,
} from "@/components/admin/ui";
import { AdminCard } from "@/components/admin/ui/admin-card";
import { JobEditor } from "@/components/admin/careers/job-editor";

export const dynamic = "force-dynamic";

export const metadata = {
  robots: { index: false, follow: false },
};

type Context = { params: Promise<{ id: string }> };
type SearchParams = Promise<{ created?: string } | undefined>;

const STATUS_TONE: Record<string, "success" | "neutral" | "warning" | "danger"> = {
  PUBLISHED: "success",
  DRAFT: "neutral",
  CLOSED: "warning",
  ARCHIVED: "danger",
};

const STATUS_LABEL: Record<string, string> = {
  PUBLISHED: "Published",
  DRAFT: "Draft",
  CLOSED: "Closed",
  ARCHIVED: "Archived",
};

function toDraft(job: NonNullable<Awaited<ReturnType<typeof getJobAdmin>>>): JobDraft {
  return {
    id: job.id,
    title: job.title,
    slug: job.slug,
    department: job.department ?? "",
    location: job.location ?? "",
    type: job.type as JobDraft["type"],
    summary: job.summary,
    description: job.description,
    requirements: job.requirements,
    status: job.status,
    publishedAt: job.publishedAt,
    seoTitle: job.seoTitle,
    seoDescription: job.seoDescription,
  };
}

export default async function AdminCareersEditPage({
  params,
  searchParams,
}: {
  params: Context["params"];
  searchParams: SearchParams;
}) {
  const current = await requirePermission("CAREER_EDIT");
  const { id } = await params;
  const sp = await searchParams;
  const wasCreated = sp?.created === "1";

  const job = await getJobAdmin(id);

  if (!job) notFound();

  return (
    <div className="mx-auto w-full max-w-4xl space-y-8">
      <AdminBreadcrumbs
        items={[
          { label: "Admin", href: "/admin" },
          { label: "Careers", href: "/admin/careers" },
          { label: job.title || "Untitled" },
        ]}
      />
      <AdminPageHeader
        title={job.title || "Untitled"}
        description="Edit this vacancy. Changes are only reflected on the public site when the status is Published."
        action={
          <div className="flex items-center gap-2">
            <AdminButton href="/admin/careers" variant="secondary" size="sm">
              Back to list
            </AdminButton>
            <AdminButton href={`/admin/careers/${job.id}/applications`} variant="secondary" size="sm">
              Applications ({job.applicationCount})
            </AdminButton>
          </div>
        }
      />

      {wasCreated && (
        <div role="status" className="rounded-[var(--radius-blob)] border border-emerald-700/30 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          Vacancy created.{" "}
          {job.status === "DRAFT"
            ? "It is saved as a draft and can be published now."
            : "It is live on the public site."}
        </div>
      )}

      <div className="flex items-center gap-2">
        <AdminBadge tone={STATUS_TONE[job.status] ?? "neutral"}>
          {STATUS_LABEL[job.status] ?? job.status}
        </AdminBadge>
        <AdminButton size="sm" variant="ghost" href={`/admin/careers/preview/${job.slug}`} target="_blank" rel="noopener">
          Preview
        </AdminButton>
        {job.status === "PUBLISHED" && (
          <AdminButton size="sm" variant="ghost" href={`/careers/${job.slug}`} target="_blank" rel="noopener">
            View public
          </AdminButton>
        )}
      </div>

      <AdminCard className="p-5 sm:p-8">
        <JobEditor
          mode="edit"
          initial={toDraft(job)}
          role={current.admin.role}
        />
      </AdminCard>
    </div>
  );
}
