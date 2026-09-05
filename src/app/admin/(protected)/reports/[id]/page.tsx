import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/auth/session";
import { getReportAdmin } from "@/lib/admin/reports";
import { listReportMedia } from "@/lib/admin/media";
import type { ReportDraft } from "@/lib/admin/report-form";
import {
  AdminPageHeader,
  AdminButton,
  AdminBadge,
  AdminBreadcrumbs,
} from "@/components/admin/ui";
import { AdminCard } from "@/components/admin/ui/admin-card";
import { ReportEditor } from "@/components/admin/reports/report-editor";
import { db } from "@/lib/db";
import { PublishStatus } from "@prisma/client";

export const dynamic = "force-dynamic";

export const metadata = {
  robots: { index: false, follow: false },
};

type Context = { params: Promise<{ id: string }> };
type SearchParams = Promise<{ created?: string } | undefined>;

function toDraft(report: NonNullable<Awaited<ReturnType<typeof getReportAdmin>>>): ReportDraft {
  return {
    id: report.id,
    title: report.title,
    slug: report.slug,
    issueLabel: report.issueLabel,
    summary: report.summary,
    body: report.body,
    status: report.status,
    authorId: report.authorId,
    issueDate: report.issueDate ? report.issueDate.toISOString() : null,
    issueNumber: report.issueNumber === null ? null : String(report.issueNumber),
    isPremium: report.isPremium,
    coverUrl: report.coverUrl,
    coverMediaId: report.coverMediaId,
    pdfUrl: report.pdfUrl,
    pdfMediaId: report.pdfMediaId,
    pdfLabel: report.pdfLabel,
    seoTitle: report.seoTitle,
    seoDescription: report.seoDescription,
  };
}

export default async function AdminReportsEditPage({
  params,
  searchParams,
}: {
  params: Context["params"];
  searchParams: SearchParams;
}) {
  const current = await requirePermission("REPORT_EDIT");
  const { id } = await params;
  const sp = await searchParams;
  const wasCreated = sp?.created === "1";

  const [report, reportMedia, authors] = await Promise.all([
    getReportAdmin(id),
    listReportMedia(),
    db.teamMember.findMany({
      where: { status: PublishStatus.PUBLISHED },
      orderBy: { name: "asc" },
      select: { id: true, name: true, position: true },
    }),
  ]);

  if (!report) notFound();

  return (
    <div className="mx-auto w-full max-w-4xl space-y-8">
      <AdminBreadcrumbs
        items={[
          { label: "Admin", href: "/admin" },
          { label: "Monthly Reports", href: "/admin/reports" },
          { label: report.title || "Untitled" },
        ]}
      />
      <AdminPageHeader
        title={report.title || "Untitled"}
        description="Edit this report. Changes are only reflected on the public site when the status is Published."
        action={
          <AdminButton href="/admin/reports" variant="secondary" size="sm">
            Back to list
          </AdminButton>
        }
      />

      {wasCreated && (
        <div role="status" className="rounded-[var(--radius-blob)] border border-emerald-700/30 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          Report created.{" "}
          {report.status === "DRAFT"
            ? "It is saved as a draft and can be published now."
            : "It is live on the public site."}
        </div>
      )}

      <div className="flex items-center gap-2">
        <AdminBadge
          tone={report.status === "PUBLISHED" ? "success" : report.status === "DRAFT" ? "neutral" : "warning"}
        >
          {report.status === "PUBLISHED"
            ? "Published"
            : report.status === "DRAFT"
              ? "Draft"
              : "Archived"}
        </AdminBadge>
        {report.isPremium && (
          <AdminBadge tone="warning">
            Premium
          </AdminBadge>
        )}
        <AdminButton size="sm" variant="ghost" href={`/admin/reports/preview/${report.slug}`} target="_blank" rel="noopener">
          Preview
        </AdminButton>
      </div>

      <AdminCard className="p-5 sm:p-8">
        <ReportEditor
          mode="edit"
          initial={toDraft(report)}
          role={current.admin.role}
          reportMedia={reportMedia}
          authors={authors}
        />
      </AdminCard>
    </div>
  );
}
