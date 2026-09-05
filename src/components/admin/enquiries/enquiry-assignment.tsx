"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { assignEnquiry } from "@/lib/admin/enquiries-actions";
import { AdminButton } from "@/components/admin/ui/admin-button";

type EnquiryAssignmentProps = {
  enquiryId: string;
  currentAssigneeId: string | null;
  assignableAdmins: { id: string; name: string }[];
};

export function EnquiryAssignment({
  enquiryId,
  currentAssigneeId,
  assignableAdmins,
}: EnquiryAssignmentProps) {
  const router = useRouter();
  const [adminId, setAdminId] = useState<string>(currentAssigneeId ?? "");
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);

  function handleAssign() {
    if ((adminId || "") === (currentAssigneeId ?? "")) return;
    startTransition(async () => {
      const result = await assignEnquiry(enquiryId, adminId);
      if (result.ok) {
        setMessage("Assignment saved.");
        router.refresh();
      } else {
        setMessage(result.error ?? "Could not save assignment.");
      }
    });
  }

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
      <select
        value={adminId}
        onChange={(e) => {
          setAdminId(e.target.value);
          setMessage(null);
        }}
        disabled={pending}
        className="rounded-[var(--radius-blob)] border border-line bg-paper px-3.5 py-2.5 text-sm text-ink outline-none focus:border-gold-500"
      >
        <option value="">Unassigned</option>
        {assignableAdmins.map((admin) => (
          <option key={admin.id} value={admin.id}>
            {admin.name}
          </option>
        ))}
      </select>
      <AdminButton
        size="sm"
        variant="secondary"
        disabled={pending || (adminId || "") === (currentAssigneeId ?? "")}
        onClick={handleAssign}
      >
        {pending ? "Saving…" : "Assign"}
      </AdminButton>
      {message && <span className="text-xs text-ink-soft">{message}</span>}
    </div>
  );
}