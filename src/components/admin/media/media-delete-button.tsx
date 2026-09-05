"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { MediaFormState } from "@/lib/admin/media-form";
import { deleteMedia } from "@/lib/admin/media-actions";
import { AdminButton } from "@/components/admin/ui/admin-button";
import { AdminConfirmDialog } from "@/components/admin/ui/admin-confirm-dialog";

export function MediaDeleteButton({ id }: { id: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirmDelete() {
    setBusy(true);
    setError(null);
    const formData = new FormData();
    formData.set("id", id);
    const result: MediaFormState = await deleteMedia(formData);
    setBusy(false);
    if (result.ok) {
      router.push("/admin/media?deleted=1");
    } else {
      setError(result.error ?? "The media record could not be deleted.");
    }
  }

  return (
    <>
      <AdminButton size="sm" variant="danger" onClick={() => setOpen(true)}>
        Delete
      </AdminButton>

      {error && (
        <div role="alert" className="mt-4 rounded-[var(--radius-blob)] bg-red-600/10 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <AdminConfirmDialog
        open={open}
        onClose={() => setOpen(false)}
        onConfirm={() => void confirmDelete()}
        title="Delete this asset?"
        description="This permanently removes the media record and its stored object. Assets still referenced by live content cannot be deleted."
        confirmLabel="Delete asset"
        busy={busy}
      />
    </>
  );
}