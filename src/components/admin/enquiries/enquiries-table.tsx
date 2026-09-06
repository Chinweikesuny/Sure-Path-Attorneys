"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { EnquiryStatus } from "@prisma/client";
import type { EnquiryListItem } from "@/lib/admin/enquiries";
import { ENQUIRY_STATUS_LABEL, ENQUIRY_STATUS_OPTIONS, ENQUIRY_STATUS_TONE } from "@/lib/admin/enquiry-form";
import { updateEnquiryStatus } from "@/lib/admin/enquiries-actions";
import { followUpOutcome } from "@/lib/admin/analytics-helpers";
import { AdminTable, AdminTableRow, AdminTableCell } from "@/components/admin/ui/admin-table";
import { AdminBadge } from "@/components/admin/ui/admin-badge";
import { AdminButton } from "@/components/admin/ui/admin-button";

type EnquiriesTableProps = {
  enquiries: EnquiryListItem[];
};

function formatDate(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(d);
}

export function EnquiriesTable({ enquiries }: EnquiriesTableProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [inlineError, setInlineError] = useState<string | null>(null);

  function handleStatusChange(enquiryId: string, newStatus: string) {
    setUpdatingId(enquiryId);
    setInlineError(null);
    startTransition(async () => {
      const result = await updateEnquiryStatus(enquiryId, newStatus as EnquiryStatus);
      setUpdatingId(null);
      if (result.ok) {
        router.refresh();
      } else {
        setInlineError(result.error ?? "Could not update status.");
        router.refresh();
      }
    });
  }

  return (
    <div>
      {inlineError && (
        <p role="alert" className="border-b border-line px-4 py-2 text-xs text-red-700">
          {inlineError}
        </p>
      )}
      <AdminTable
        headers={["From", "Contact", "Subject", "Status", "Assigned", "Date", "Age", "Actions"]}
        caption="Website enquiries"
      >
        {enquiries.map((enquiry) => (
          <AdminTableRow key={enquiry.id}>
            <AdminTableCell strong>
              <a href={`/admin/enquiries/${enquiry.id}`} className="font-medium text-navy-800 hover:underline">
                {enquiry.name}
              </a>
              {enquiry.noteCount > 0 && (
                <div className="mt-0.5 text-xs text-gold-600">
                  {enquiry.noteCount} note{enquiry.noteCount === 1 ? "" : "s"}
                </div>
              )}
            </AdminTableCell>
            <AdminTableCell>
              <span className="text-xs text-ink-soft">{enquiry.email}</span>
            </AdminTableCell>
            <AdminTableCell>
              <span className="text-xs text-ink-soft">{enquiry.subject || "—"}</span>
            </AdminTableCell>
            <AdminTableCell>
              <div className="flex items-center gap-2">
                <AdminBadge tone={ENQUIRY_STATUS_TONE[enquiry.status]}>
                  {ENQUIRY_STATUS_LABEL[enquiry.status]}
                </AdminBadge>
                <select
                  value={enquiry.status}
                  onChange={(e) => handleStatusChange(enquiry.id, e.target.value)}
                  disabled={pending && updatingId === enquiry.id}
                  className="rounded border border-line bg-paper px-2 py-1 text-xs text-ink outline-none focus:border-gold-500"
                  aria-label={`Change status for ${enquiry.name}`}
                >
                  {ENQUIRY_STATUS_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </AdminTableCell>
            <AdminTableCell>
              <span className="text-xs text-ink-soft">{enquiry.assignedTo?.name || "—"}</span>
            </AdminTableCell>
            <AdminTableCell>
              <span className="text-xs text-ink-soft">{formatDate(enquiry.createdAt)}</span>
            </AdminTableCell>
            <AdminTableCell>
              <div className="flex flex-col items-start gap-1">
                <span className="text-xs text-ink-soft">
                  {enquiry.ageDays === 0 ? "today" : `${enquiry.ageDays}d`}
                </span>
                {enquiry.followUpAt &&
                  (followUpOutcome(enquiry.followUpAt) === "overdue" ? (
                    <AdminBadge tone="danger">Overdue</AdminBadge>
                  ) : followUpOutcome(enquiry.followUpAt) === "due-today" ? (
                    <AdminBadge tone="warning">Due today</AdminBadge>
                  ) : null)}
              </div>
            </AdminTableCell>
            <AdminTableCell>
              <AdminButton size="sm" variant="ghost" href={`/admin/enquiries/${enquiry.id}`}>
                View
              </AdminButton>
            </AdminTableCell>
          </AdminTableRow>
        ))}
      </AdminTable>
    </div>
  );
}