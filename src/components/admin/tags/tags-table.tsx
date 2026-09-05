"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { TagListItem } from "@/lib/admin/tags";
import type { TagFormState } from "@/lib/admin/tag-form";
import { deleteTag } from "@/lib/admin/tag-actions";
import { AdminTable, AdminTableRow, AdminTableCell } from "@/components/admin/ui/admin-table";
import { AdminButton } from "@/components/admin/ui/admin-button";
import { AdminConfirmDialog } from "@/components/admin/ui/admin-confirm-dialog";

type TagsTableProps = {
  tags: TagListItem[];
  canDelete: boolean;
};

function formatDate(date: Date | string | null): string {
  if (!date) return "—";
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric" }).format(d);
}

export function TagsTable({ tags, canDelete }: TagsTableProps) {
  const router = useRouter();
  const [pendingDelete, setPendingDelete] = useState<TagListItem | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirmDelete() {
    if (!pendingDelete) return;
    setBusy(true);
    setError(null);
    const formData = new FormData();
    formData.set("id", pendingDelete.id);
    const result: TagFormState = await deleteTag(formData);
    setBusy(false);
    if (result.ok) {
      setPendingDelete(null);
      router.refresh();
    } else {
      setError(result.error ?? "The tag could not be deleted.");
    }
  }

  return (
    <>
      <AdminTable
        headers={["Tag", "Articles", "Updated", "Actions"]}
        caption="Insight tags"
      >
        {tags.map((tag) => (
          <AdminTableRow key={tag.id}>
            <AdminTableCell strong>
              <a href={`/admin/tags/${tag.id}`} className="font-medium text-navy-800 hover:underline">
                {tag.name}
              </a>
              <div className="text-xs text-ink-faint">{tag.slug}</div>
            </AdminTableCell>
            <AdminTableCell>
              <span className="text-xs text-ink-soft">{tag.articleCount}</span>
            </AdminTableCell>
            <AdminTableCell>
              <span className="text-xs text-ink-soft">{formatDate(tag.updatedAt)}</span>
            </AdminTableCell>
            <AdminTableCell>
              <div className="flex items-center gap-2">
                <AdminButton size="sm" variant="ghost" href={`/admin/tags/${tag.id}`}>
                  Edit
                </AdminButton>
                {canDelete && (
                  <AdminButton size="sm" variant="ghost" onClick={() => setPendingDelete(tag)}>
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
        title={`Delete ${pendingDelete?.name ?? "this tag"}?`}
        description={
          pendingDelete && pendingDelete.articleCount > 0
            ? `This will remove the tag from ${pendingDelete.articleCount} ${
                pendingDelete.articleCount === 1 ? "article" : "articles"
              } (articles are not deleted). This cannot be undone.`
            : "This permanently removes the tag. Articles are not affected. This cannot be undone."
        }
        confirmLabel="Delete tag"
        busy={busy}
      />
    </>
  );
}