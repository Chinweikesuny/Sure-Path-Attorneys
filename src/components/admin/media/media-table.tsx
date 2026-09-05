"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { MediaVisibility } from "@prisma/client";
import type { MediaListItem } from "@/lib/admin/media";
import type { MediaFormState } from "@/lib/admin/media-form";
import { MEDIA_KIND_LABELS, VISIBILITY_LABELS } from "@/lib/admin/media-form";
import { deleteMedia } from "@/lib/admin/media-actions";
import { AdminTable, AdminTableRow, AdminTableCell } from "@/components/admin/ui/admin-table";
import { AdminBadge } from "@/components/admin/ui/admin-badge";
import { AdminButton } from "@/components/admin/ui/admin-button";
import { AdminConfirmDialog } from "@/components/admin/ui/admin-confirm-dialog";

export type MediaTableProps = {
  items: MediaListItem[];
  canEdit: boolean;
  canDelete: boolean;
};

function formatBytes(bytes: number | null): string {
  if (bytes === null) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric" }).format(d);
}

function typeLabel(item: MediaListItem): string {
  return MEDIA_KIND_LABELS[item.kind] ?? item.kind;
}

export function MediaTable({ items, canEdit, canDelete }: MediaTableProps) {
  const router = useRouter();
  const [pendingDelete, setPendingDelete] = useState<MediaListItem | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirmDelete() {
    if (!pendingDelete) return;
    setBusy(true);
    setError(null);
    const formData = new FormData();
    formData.set("id", pendingDelete.id);
    const result: MediaFormState = await deleteMedia(formData);
    setBusy(false);
    if (result.ok) {
      setPendingDelete(null);
      router.refresh();
    } else {
      setError(result.error ?? "The media record could not be deleted.");
    }
  }

  return (
    <>
      <AdminTable
        headers={["Asset", "Type", "Access", "File", "Uploaded", "Actions"]}
        caption="Media library"
      >
        {items.map((item) => (
          <AdminTableRow key={item.id}>
            <AdminTableCell strong>
              <a href={`/admin/media/${item.id}`} className="font-medium text-navy-800 hover:underline">
                {item.title || item.originalFilename || item.id}
              </a>
              <div className="text-xs text-ink-faint">{item.originalFilename || item.objectKey}</div>
            </AdminTableCell>
            <AdminTableCell>
              <span className="text-xs text-ink-soft">{typeLabel(item)}</span>
            </AdminTableCell>
            <AdminTableCell>
              <AdminBadge tone={item.visibility === MediaVisibility.PUBLIC ? "success" : "warning"}>
                {VISIBILITY_LABELS[item.visibility] ?? item.visibility}
              </AdminBadge>
            </AdminTableCell>
            <AdminTableCell>
              <span className="text-xs text-ink-soft">
                {formatBytes(item.sizeBytes)}
                {item.mimeType ? ` · ${item.mimeType}` : ""}
              </span>
            </AdminTableCell>
            <AdminTableCell>
              <span className="text-xs text-ink-soft">{formatDate(item.createdAt)}</span>
            </AdminTableCell>
            <AdminTableCell>
              <div className="flex items-center gap-2">
                {canEdit && (
                  <AdminButton size="sm" variant="ghost" href={`/admin/media/${item.id}`}>
                    Edit
                  </AdminButton>
                )}
                {canDelete && (
                  <AdminButton size="sm" variant="ghost" onClick={() => setPendingDelete(item)}>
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
        title={`Delete ${pendingDelete?.title || pendingDelete?.originalFilename || "this asset"}?`}
        description="This permanently removes the media record and its stored object. Assets still referenced by live content cannot be deleted."
        confirmLabel="Delete asset"
        busy={busy}
      />
    </>
  );
}