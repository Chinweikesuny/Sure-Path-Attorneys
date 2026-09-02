"use client";

import { AdminDialog } from "./admin-dialog";
import { AdminButton } from "./admin-button";

type AdminConfirmDialogProps = {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
  title: string;
  description: string;
  confirmLabel?: string;
  busy?: boolean;
};

/** Confirm-action dialog (destructive or otherwise) built on AdminDialog. */
export function AdminConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = "Confirm",
  busy = false,
}: AdminConfirmDialogProps) {
  return (
    <AdminDialog
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      footer={
        <>
          <AdminButton variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </AdminButton>
          <AdminButton variant="danger" onClick={() => void onConfirm()} disabled={busy}>
            {confirmLabel}
          </AdminButton>
        </>
      }
    />
  );
}