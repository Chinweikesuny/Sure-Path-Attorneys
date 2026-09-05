"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { PublishStatus } from "@prisma/client";
import type { ReportListItem } from "@/lib/admin/reports";
import type { ReportFormState } from "@/lib/admin/report-form";
import { deleteReport, publishReport } from "@/lib/admin/report-actions";
import { AdminTable, AdminTableRow, AdminTableCell } from "@/components/admin/ui/admin-table";
import { AdminBadge } from "@/components/admin/ui/admin-badge";
import { AdminButton } from "@/components/admin/ui/admin-button";
import { AdminConfirmDialog } from "@/components/admin/ui/admin-confirm-dialog";

type ReportsTableProps = {
  reports: ReportListItem[];
  canDelete: boolean;
  canPublish: boolean;
};

const STATUS_TONE: Record<PublishStatus, "success" | "neutral" | "warning"> = {
  [PublishStatus.PUBLISHED]: "success",
  [PublishStatus.DRAFT]: "neutral",
  [PublishStatus.ARCHIVED]: "warning",
};

function formatDate(date: Date | string | null): string {
  if (!date) return "—";
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric" }).format(d);
}

export function ReportsTable({ reports, canDelete, canPublish }: ReportsTableProps) {
  const router = useRouter();
  const [pendingDelete, setPendingDelete] = useState<ReportListItem | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirmDelete() {
    if (!pendingDelete) return;
    setBusy(true);
    setError(null);
    const formData = new FormData();
    formData.set("id", pendingDelete.id);
    const result: ReportFormState = await deleteReport(formData);
    setBusy(false);
    if (result.ok) {
      setPendingDelete(null);
      router.refresh();
    } else {
      setError(result.error ?? "The report could not be deleted.");
    }
  }

  async function handlePublish(report: ReportListItem) {
    setBusy(true);
    setError(null);
    const formData = new FormData();
    formData.set("id", report.id);
    const result: ReportFormState = await publishReport(formData);
    setBusy(false);
    if (result.ok) {
      router.refresh();
    } else {
      setError(result.error ?? "The report could not be published.");
    }
  }

  return (
    <>
      <AdminTable
        headers={["Report", "Edition", "Status", "PDF", "Leads", "Published", "Updated", "Actions"]}
        caption="Monthly reports"
      >
        {reports.map((report) => (
          <AdminTableRow key={report.id}>
            <AdminTableCell strong>
              <a href={`/admin/reports/${report.id}`} className="font-medium text-navy-800 hover:underline">
                {report.title}
              </a>
              <div className="flex items-center gap-2 text-xs text-ink-faint">
                <span>{report.slug}</span>
                {report.isPremium && (
                  <AdminBadge tone="warning">Premium</AdminBadge>
                )}
              </div>
            </AdminTableCell>
            <AdminTableCell>
              <span className="text-xs text-ink-soft">{report.issueLabel}</span>
            </AdminTableCell>
            <AdminTableCell>
              <AdminBadge tone={STATUS_TONE[report.status]}>
                {report.status === PublishStatus.PUBLISHED
                  ? "Published"
                  : report.status === PublishStatus.DRAFT
                    ? "Draft"
                    : "Archived"}
              </AdminBadge>
            </AdminTableCell>
            <AdminTableCell>
              <span className="text-xs text-ink-soft">
                {report.hasPdf ? (report.isPremium ? "Gated" : "Available") : "—"}
              </span>
            </AdminTableCell>
            <AdminTableCell>
              <span className="text-xs text-ink-soft">{report.leadCount}</span>
            </AdminTableCell>
            <AdminTableCell>
              <span className="text-xs text-ink-soft">{formatDate(report.publishedAt)}</span>
            </AdminTableCell>
            <AdminTableCell>
              <span className="text-xs text-ink-soft">{formatDate(report.updatedAt)}</span>
            </AdminTableCell>
            <AdminTableCell>
              <div className="flex items-center gap-2">
                <AdminButton size="sm" variant="ghost" href={`/admin/reports/${report.id}`}>
                  Edit
                </AdminButton>
                {canPublish && report.status !== PublishStatus.PUBLISHED && (
                  <AdminButton size="sm" variant="ghost" onClick={() => void handlePublish(report)}>
                    Publish
                  </AdminButton>
                )}
                {report.status !== PublishStatus.ARCHIVED && (
                  <AdminButton size="sm" variant="ghost" href={`/reports/${report.slug}`} target="_blank" rel="noopener">
                    View
                  </AdminButton>
                )}
                <AdminButton size="sm" variant="ghost" href={`/admin/reports/${report.id}/leads`}>
                  Leads
                </AdminButton>
                {canDelete && report.status !== PublishStatus.ARCHIVED && (
                  <AdminButton size="sm" variant="ghost" onClick={() => setPendingDelete(report)}>
                    Delete
                  </AdminButton>
                )}
              </div>
            </AdminTableCell>
          </AdminTableRow>
        ))}
      </AdminTable>

      {error && (
        <div role="alert" className="px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <AdminConfirmDialog
        open={!!pendingDelete}
        onClose={() => setPendingDelete(null)}
        onConfirm={() => void confirmDelete()}
        title={`Delete ${pendingDelete?.title ?? "this report"}?`}
        description="This permanently removes the report and its associated download leads from the site. Prefer archiving published content — a hard delete cannot be undone."
        confirmLabel="Delete report"
        busy={busy}
      />
    </>
  );
}
