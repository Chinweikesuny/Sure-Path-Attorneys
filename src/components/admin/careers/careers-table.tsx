"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { JobStatus } from "@prisma/client";
import type { JobListItem } from "@/lib/admin/careers";
import type { JobFormState } from "@/lib/admin/job-form";
import { deleteJob } from "@/lib/admin/careers-actions";
import { AdminTable, AdminTableRow, AdminTableCell } from "@/components/admin/ui/admin-table";
import { AdminBadge } from "@/components/admin/ui/admin-badge";
import { AdminButton } from "@/components/admin/ui/admin-button";
import { AdminConfirmDialog } from "@/components/admin/ui/admin-confirm-dialog";

type CareersTableProps = {
  jobs: JobListItem[];
  canDelete: boolean;
  canPublish: boolean;
};

const STATUS_TONE: Record<JobStatus, "success" | "neutral" | "warning" | "danger"> = {
  [JobStatus.PUBLISHED]: "success",
  [JobStatus.DRAFT]: "neutral",
  [JobStatus.CLOSED]: "warning",
  [JobStatus.ARCHIVED]: "danger",
};

const STATUS_LABEL: Record<JobStatus, string> = {
  [JobStatus.PUBLISHED]: "Published",
  [JobStatus.DRAFT]: "Draft",
  [JobStatus.CLOSED]: "Closed",
  [JobStatus.ARCHIVED]: "Archived",
};

const TYPE_LABEL: Record<string, string> = {
  FULL_TIME: "Full-time",
  PART_TIME: "Part-time",
  CONTRACT: "Contract",
  INTERNSHIP: "Internship",
};

function formatDate(date: Date | string | null): string {
  if (!date) return "—";
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric" }).format(d);
}

export function CareersTable({ jobs, canDelete, canPublish }: CareersTableProps) {
  const router = useRouter();
  const [pendingDelete, setPendingDelete] = useState<JobListItem | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirmDelete() {
    if (!pendingDelete) return;
    setBusy(true);
    setError(null);
    const formData = new FormData();
    formData.set("id", pendingDelete.id);
    const result: JobFormState = await deleteJob(formData);
    setBusy(false);
    if (result.ok) {
      setPendingDelete(null);
      router.refresh();
    } else {
      setError(result.error ?? "The job could not be deleted.");
    }
  }

  return (
    <>
      <AdminTable
        headers={["Job", "Department", "Location", "Type", "Status", "Applications", "Updated", "Actions"]}
        caption="Career vacancies"
      >
        {jobs.map((job) => (
          <AdminTableRow key={job.id}>
            <AdminTableCell strong>
              <a href={`/admin/careers/${job.id}`} className="font-medium text-navy-800 hover:underline">
                {job.title}
              </a>
              <div className="text-xs text-ink-faint">{job.slug}</div>
            </AdminTableCell>
            <AdminTableCell>
              <span className="text-xs text-ink-soft">{job.department || "—"}</span>
            </AdminTableCell>
            <AdminTableCell>
              <span className="text-xs text-ink-soft">{job.location || "—"}</span>
            </AdminTableCell>
            <AdminTableCell>
              <span className="text-xs text-ink-soft">{TYPE_LABEL[job.type] ?? job.type}</span>
            </AdminTableCell>
            <AdminTableCell>
              <AdminBadge tone={STATUS_TONE[job.status]}>
                {STATUS_LABEL[job.status]}
              </AdminBadge>
            </AdminTableCell>
            <AdminTableCell>
              <span className="text-xs text-ink-soft">{job.applicationCount}</span>
            </AdminTableCell>
            <AdminTableCell>
              <span className="text-xs text-ink-soft">{formatDate(job.updatedAt)}</span>
            </AdminTableCell>
            <AdminTableCell>
              <div className="flex items-center gap-2">
                <AdminButton size="sm" variant="ghost" href={`/admin/careers/${job.id}`}>
                  Edit
                </AdminButton>
                {canPublish && job.status !== JobStatus.PUBLISHED && (
                  <AdminButton size="sm" variant="ghost" href={`/admin/careers/${job.id}?action=publish`}>
                    Publish
                  </AdminButton>
                )}
                {job.status === JobStatus.PUBLISHED && (
                  <AdminButton size="sm" variant="ghost" href={`/careers/${job.slug}`} target="_blank" rel="noopener">
                    View
                  </AdminButton>
                )}
                <AdminButton size="sm" variant="ghost" href={`/admin/careers/preview/${job.slug}`} target="_blank" rel="noopener">
                  Preview
                </AdminButton>
                <AdminButton size="sm" variant="ghost" href={`/admin/careers/${job.id}/applications`}>
                  Applications
                </AdminButton>
                {canDelete && job.status !== JobStatus.ARCHIVED && (
                  <AdminButton size="sm" variant="ghost" onClick={() => setPendingDelete(job)}>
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
        title={`Delete ${pendingDelete?.title ?? "this job"}?`}
        description="This permanently removes the vacancy and all associated applications. Prefer archiving published content — a hard delete cannot be undone."
        confirmLabel="Delete vacancy"
        busy={busy}
      />
    </>
  );
}
