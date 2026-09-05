"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { deleteEnquiry } from "@/lib/admin/enquiries-actions";
import { AdminButton } from "@/components/admin/ui/admin-button";
import { AdminConfirmDialog } from "@/components/admin/ui/admin-confirm-dialog";

type DeleteEnquiryButtonProps = {
  enquiryId: string;
  name: string;
};

export function DeleteEnquiryButton({ enquiryId, name }: DeleteEnquiryButtonProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function handleConfirm() {
    startTransition(async () => {
      const result = await deleteEnquiry(enquiryId);
      if (result.ok) {
        setOpen(false);
        router.push("/admin/enquiries");
        router.refresh();
      } else {
        setError(result.error ?? "Could not delete the enquiry.");
        setOpen(false);
      }
    });
  }

  return (
    <>
      <AdminButton variant="danger" size="sm" onClick={() => setOpen(true)}>
        Delete enquiry
      </AdminButton>
      {error && <p className="mt-2 text-xs text-red-700">{error}</p>}
      <AdminConfirmDialog
        open={open}
        onClose={() => setOpen(false)}
        onConfirm={handleConfirm}
        title="Delete enquiry?"
        description={`This will permanently remove the enquiry from ${name} and all of its internal notes. This action cannot be undone.`}
        confirmLabel="Delete permanently"
        busy={pending}
      />
    </>
  );
}