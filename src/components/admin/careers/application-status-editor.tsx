"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ApplicationStatus } from "@prisma/client";
import { APPLICATION_STATUS_OPTIONS } from "@/lib/admin/application-form";
import { updateApplicationStatus } from "@/lib/admin/applications-actions";
import { AdminButton } from "@/components/admin/ui/admin-button";

type ApplicationStatusEditorProps = {
  applicationId: string;
  currentStatus: ApplicationStatus;
};

export function ApplicationStatusEditor({ applicationId, currentStatus }: ApplicationStatusEditorProps) {
  const router = useRouter();
  const [status, setStatus] = useState<ApplicationStatus>(currentStatus);
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);

  function handleUpdate() {
    if (status === currentStatus) return;
    startTransition(async () => {
      const result = await updateApplicationStatus(applicationId, status);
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
    <div className="flex items-center gap-3">
      <select
        value={status}
        onChange={(e) => { setStatus(e.target.value as ApplicationStatus); setMessage(null); }}
        disabled={pending}
        className="rounded-[var(--radius-blob)] border border-line bg-paper px-3.5 py-2.5 text-sm text-ink outline-none focus:border-gold-500"
      >
        {APPLICATION_STATUS_OPTIONS.map((opt) => (
          <option key={opt.value} value={opt.value}>{opt.label}</option>
        ))}
      </select>
      <AdminButton
        size="sm"
        disabled={pending || status === currentStatus}
        onClick={handleUpdate}
      >
        {pending ? "Updating…" : "Update"}
      </AdminButton>
      {message && (
        <span className="text-xs text-ink-soft">{message}</span>
      )}
    </div>
  );
}
