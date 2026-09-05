"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ApplicationStatus } from "@prisma/client";
import type { ApplicationListItem } from "@/lib/admin/applications";
import { APPLICATION_STATUS_OPTIONS } from "@/lib/admin/application-form";
import { updateApplicationStatus } from "@/lib/admin/applications-actions";
import { AdminTable, AdminTableRow, AdminTableCell } from "@/components/admin/ui/admin-table";
import { AdminBadge } from "@/components/admin/ui/admin-badge";
import { AdminButton } from "@/components/admin/ui/admin-button";

type ApplicationsTableProps = {
  applications: ApplicationListItem[];
};

const STATUS_TONE: Record<ApplicationStatus, "success" | "neutral" | "warning" | "danger" | "navy" | "gold"> = {
  [ApplicationStatus.SUBMITTED]: "neutral",
  [ApplicationStatus.UNDER_REVIEW]: "navy",
  [ApplicationStatus.SHORTLISTED]: "gold",
  [ApplicationStatus.INTERVIEW]: "gold",
  [ApplicationStatus.OFFERED]: "success",
  [ApplicationStatus.REJECTED]: "danger",
  [ApplicationStatus.WITHDRAWN]: "warning",
};

const STATUS_LABEL: Record<ApplicationStatus, string> = {
  [ApplicationStatus.SUBMITTED]: "Submitted",
  [ApplicationStatus.UNDER_REVIEW]: "Under Review",
  [ApplicationStatus.SHORTLISTED]: "Shortlisted",
  [ApplicationStatus.INTERVIEW]: "Interview",
  [ApplicationStatus.OFFERED]: "Offered",
  [ApplicationStatus.REJECTED]: "Rejected",
  [ApplicationStatus.WITHDRAWN]: "Withdrawn",
};

function formatDate(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric" }).format(d);
}

export function ApplicationsTable({ applications }: ApplicationsTableProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  function handleStatusChange(applicationId: string, newStatus: string) {
    setUpdatingId(applicationId);
    startTransition(async () => {
      const result = await updateApplicationStatus(applicationId, newStatus as ApplicationStatus);
      setUpdatingId(null);
      if (result.ok) {
        router.refresh();
      }
    });
  }

  return (
    <AdminTable
      headers={["Applicant", "Email", "Phone", "Applied For", "Status", "Date", "Actions"]}
      caption="Job applications"
    >
      {applications.map((app) => (
        <AdminTableRow key={app.id}>
          <AdminTableCell strong>
            <a href={`/admin/careers/applications/${app.id}`} className="font-medium text-navy-800 hover:underline">
              {app.fullName}
            </a>
            {app.hasCv && (
              <div className="mt-0.5 text-xs text-gold-600">Has CV</div>
            )}
          </AdminTableCell>
          <AdminTableCell>
            <span className="text-xs text-ink-soft">{app.email}</span>
          </AdminTableCell>
          <AdminTableCell>
            <span className="text-xs text-ink-soft">{app.phone || "—"}</span>
          </AdminTableCell>
          <AdminTableCell>
            <span className="text-xs text-ink-soft">{app.jobTitle}</span>
          </AdminTableCell>
          <AdminTableCell>
            <div className="flex items-center gap-2">
              <AdminBadge tone={STATUS_TONE[app.status]}>
                {STATUS_LABEL[app.status]}
              </AdminBadge>
              <select
                value={app.status}
                onChange={(e) => handleStatusChange(app.id, e.target.value)}
                disabled={pending && updatingId === app.id}
                className="rounded border border-line bg-paper px-2 py-1 text-xs text-ink outline-none focus:border-gold-500"
                aria-label={`Change status for ${app.fullName}`}
              >
                {APPLICATION_STATUS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </AdminTableCell>
          <AdminTableCell>
            <span className="text-xs text-ink-soft">{formatDate(app.createdAt)}</span>
          </AdminTableCell>
          <AdminTableCell>
            <AdminButton size="sm" variant="ghost" href={`/admin/careers/applications/${app.id}`}>
              View
            </AdminButton>
          </AdminTableCell>
        </AdminTableRow>
      ))}
    </AdminTable>
  );
}
