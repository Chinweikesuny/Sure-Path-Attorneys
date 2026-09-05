import { requirePermission } from "@/lib/auth/session";
import {
  AdminPageHeader,
  AdminButton,
  AdminBreadcrumbs,
} from "@/components/admin/ui";
import { AdminCard } from "@/components/admin/ui/admin-card";
import { ReportEditor } from "@/components/admin/reports/report-editor";
import { listReportMedia } from "@/lib/admin/media";
import { db } from "@/lib/db";
import { PublishStatus } from "@prisma/client";

export const dynamic = "force-dynamic";

export const metadata = {
  robots: { index: false, follow: false },
};

export default async function AdminReportsNewPage() {
  const current = await requirePermission("REPORT_CREATE");

  const [reportMedia, authors] = await Promise.all([
    listReportMedia(),
    db.teamMember.findMany({
      where: { status: PublishStatus.PUBLISHED },
      orderBy: { name: "asc" },
      select: { id: true, name: true, position: true },
    }),
  ]);

  return (
    <div className="mx-auto w-full max-w-4xl space-y-8">
      <AdminBreadcrumbs
        items={[
          { label: "Admin", href: "/admin" },
          { label: "Monthly Reports", href: "/admin/reports" },
          { label: "New report" },
        ]}
      />
      <AdminPageHeader
        title="Create a report"
        description="Compose a monthly report in Markdown. You can save a draft now and publish later."
        action={
          <AdminButton href="/admin/reports" variant="secondary" size="sm">
            Back to list
          </AdminButton>
        }
      />

      <AdminCard className="p-5 sm:p-8">
        <ReportEditor mode="create" role={current.admin.role} reportMedia={reportMedia} authors={authors} />
      </AdminCard>
    </div>
  );
}
