import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/auth/session";
import { getReportBySlugForPreview } from "@/lib/admin/reports";
import { AdminButton } from "@/components/admin/ui";
import { ArticleMarkdown } from "@/components/content/article-markdown";

export const dynamic = "force-dynamic";

export const metadata = {
  robots: { index: false, follow: false },
};

type Context = { params: Promise<{ slug: string }> };

export default async function AdminReportsPreviewPage({ params }: Context) {
  await requirePermission("REPORT_VIEW");
  const { slug } = await params;
  const report = await getReportBySlugForPreview(slug);

  if (!report) notFound();

  return (
    <div className="mx-auto w-full max-w-3xl space-y-8">
      <div className="flex items-center justify-between gap-4 rounded-[var(--radius-blob)] border border-gold-500/40 bg-gold-500/10 px-4 py-3">
        <p className="text-sm text-gold-700">
          Previewing <strong>{report.title}</strong> — current status:{" "}
          {report.status === "DRAFT" ? "Draft" : report.status === "ARCHIVED" ? "Archived" : "Published"}.
        </p>
        <AdminButton href={`/admin/reports/${report.id}`} variant="secondary" size="sm">
          Back to editor
        </AdminButton>
      </div>

      <article className="bg-paper p-6 ring-1 ring-line sm:p-10">
        <div className="border-b border-line pb-6">
          <div className="flex items-center gap-2 text-xs text-ink-faint">
            <span className="overline text-gold-600">Monthly Insight Report</span>
            <span aria-hidden="true">·</span>
            <span>{report.issueLabel}</span>
          </div>
          <h1 className="h1 mt-2 text-navy-900">{report.title}</h1>
          {report.summary && <p className="mt-3 text-lg text-ink-soft">{report.summary}</p>}
        </div>
        <div className="mt-8">
          <ArticleMarkdown source={report.body} />
        </div>
      </article>
    </div>
  );
}
