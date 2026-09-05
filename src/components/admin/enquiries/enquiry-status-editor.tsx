"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { EnquiryStatus } from "@prisma/client";
import { ENQUIRY_STATUS_OPTIONS, ENQUIRY_STATUS_LABEL } from "@/lib/admin/enquiry-form";
import { updateEnquiryStatus } from "@/lib/admin/enquiries-actions";
import { AdminButton } from "@/components/admin/ui/admin-button";

type EnquiryStatusEditorProps = {
  enquiryId: string;
  currentStatus: EnquiryStatus;
};

export function EnquiryStatusEditor({ enquiryId, currentStatus }: EnquiryStatusEditorProps) {
  const router = useRouter();
  const [status, setStatus] = useState<EnquiryStatus>(currentStatus);
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);

  function handleUpdate() {
    if (status === currentStatus) return;
    startTransition(async () => {
      const result = await updateEnquiryStatus(enquiryId, status);
      if (result.ok) {
        setMessage("Status updated.");
        router.refresh();
      } else {
        setMessage(result.error ?? "Could not update status.");
        setStatus(currentStatus);
      }
    });
  }

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
      <select
        value={status}
        onChange={(e) => {
          setStatus(e.target.value as EnquiryStatus);
          setMessage(null);
        }}
        disabled={pending}
        className="rounded-[var(--radius-blob)] border border-line bg-paper px-3.5 py-2.5 text-sm text-ink outline-none focus:border-gold-500"
      >
        {ENQUIRY_STATUS_OPTIONS.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
      <AdminButton size="sm" disabled={pending || status === currentStatus} onClick={handleUpdate}>
        {pending ? "Updating…" : "Update"}
      </AdminButton>
      {message && <span className="text-xs text-ink-soft">{message}</span>}
      <p className="text-xs text-ink-faint sm:ml-auto">
        Current: {ENQUIRY_STATUS_LABEL[currentStatus]}
      </p>
    </div>
  );
}