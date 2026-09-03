import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/auth/session";
import { getJobBySlugForPreview } from "@/lib/admin/careers";
import { AdminButton, AdminBadge } from "@/components/admin/ui";
import { ArticleMarkdown } from "@/components/content/article-markdown";

export const dynamic = "force-dynamic";

export const metadata = {
  robots: { index: false, follow: false },
};

type Context = { params: Promise<{ slug: string }> };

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

const TYPE_LABEL: Record<string, string> = {
  FULL_TIME: "Full-time",
  PART_TIME: "Part-time",
  CONTRACT: "Contract",
  INTERNSHIP: "Internship",
};

export default async function AdminCareersPreviewPage({ params }: Context) {
  await requirePermission("CAREER_VIEW");
  const { slug } = await params;
  const job = await getJobBySlugForPreview(slug);

  if (!job) notFound();

  return (
    <div className="mx-auto w-full max-w-3xl space-y-8">
      <div className="flex items-center justify-between gap-4 rounded-[var(--radius-blob)] border border-gold-500/40 bg-gold-500/10 px-4 py-3">
        <p className="text-sm text-gold-700">
          Previewing <strong>{job.title}</strong> — current status:{" "}
          <AdminBadge tone={STATUS_TONE[job.status] ?? "neutral"}>
            {STATUS_LABEL[job.status] ?? job.status}
          </AdminBadge>
        </p>
        <AdminButton href={`/admin/careers/${job.id}`} variant="secondary" size="sm">
          Back to editor
        </AdminButton>
      </div>

      <article className="bg-paper p-6 ring-1 ring-line sm:p-10">
        <div className="border-b border-line pb-6">
          <div className="flex items-center gap-2 text-xs text-ink-faint">
            {job.department && (
              <>
                <span className="overline text-gold-600">{job.department}</span>
                <span aria-hidden="true">·</span>
              </>
            )}
            <span>{TYPE_LABEL[job.type] ?? job.type}</span>
            {job.location && (
              <>
                <span aria-hidden="true">·</span>
                <span>{job.location}</span>
              </>
            )}
          </div>
          <h1 className="h1 mt-2 text-navy-900">{job.title}</h1>
          {job.summary && <p className="mt-3 text-lg text-ink-soft">{job.summary}</p>}
        </div>
        <div className="mt-8">
          <ArticleMarkdown source={job.description} />
        </div>
        {job.requirements.length > 0 && (
          <div className="mt-8 border-t border-line pt-6">
            <h2 className="font-serif text-lg text-navy-900">Requirements</h2>
            <ul className="mt-4 flex flex-col gap-2">
              {job.requirements.map((req) => (
                <li key={req} className="flex items-baseline gap-3 text-[0.9375rem] text-ink-soft">
                  <span aria-hidden="true" className="h-px w-5 shrink-0 translate-y-[-3px] bg-gold-500" />
                  {req}
                </li>
              ))}
            </ul>
          </div>
        )}
      </article>
    </div>
  );
}
