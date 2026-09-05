"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { CategoryListItem } from "@/lib/admin/categories";
import type { CategoryFormState } from "@/lib/admin/category-form";
import { deleteCategory, moveCategory } from "@/lib/admin/category-actions";
import { AdminTable, AdminTableRow, AdminTableCell } from "@/components/admin/ui/admin-table";
import { AdminButton } from "@/components/admin/ui/admin-button";
import { AdminConfirmDialog } from "@/components/admin/ui/admin-confirm-dialog";

type CategoriesTableProps = {
  categories: CategoryListItem[];
  canReorder: boolean;
  canDelete: boolean;
};

function formatDate(date: Date | string | null): string {
  if (!date) return "—";
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric" }).format(d);
}

export function CategoriesTable({ categories, canReorder, canDelete }: CategoriesTableProps) {
  const router = useRouter();
  const [pendingDelete, setPendingDelete] = useState<CategoryListItem | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirmDelete() {
    if (!pendingDelete) return;
    setBusy(true);
    setError(null);
    const formData = new FormData();
    formData.set("id", pendingDelete.id);
    const result: CategoryFormState = await deleteCategory(formData);
    setBusy(false);
    if (result.ok) {
      setPendingDelete(null);
      router.refresh();
    } else {
      setError(result.error ?? "The category could not be deleted.");
    }
  }

  async function handleMove(category: CategoryListItem, direction: "up" | "down") {
    setBusy(true);
    setError(null);
    const formData = new FormData();
    formData.set("id", category.id);
    formData.set("direction", direction);
    const result: CategoryFormState = await moveCategory(formData);
    setBusy(false);
    if (result.ok) {
      router.refresh();
    } else {
      setError(result.error ?? "The categories could not be reordered.");
    }
  }

  return (
    <>
      <AdminTable
        headers={["Category", "Articles", "Order", "Updated", "Actions"]}
        caption="Insight categories"
      >
        {categories.map((category, index) => (
          <AdminTableRow key={category.id}>
            <AdminTableCell strong>
              <a href={`/admin/categories/${category.id}`} className="font-medium text-navy-800 hover:underline">
                {category.name}
              </a>
              <div className="text-xs text-ink-faint">{category.slug}</div>
            </AdminTableCell>
            <AdminTableCell>
              <span className="text-xs text-ink-soft">{category.articleCount}</span>
            </AdminTableCell>
            <AdminTableCell>
              <span className="text-xs text-ink-soft">{category.order}</span>
            </AdminTableCell>
            <AdminTableCell>
              <span className="text-xs text-ink-soft">{formatDate(category.updatedAt)}</span>
            </AdminTableCell>
            <AdminTableCell>
              <div className="flex items-center gap-2">
                {canReorder && (
                  <>
                    <AdminButton
                      size="sm"
                      variant="ghost"
                      disabled={busy || index === 0}
                      onClick={() => void handleMove(category, "up")}
                      aria-label={`Move ${category.name} up`}
                    >
                      ↑
                    </AdminButton>
                    <AdminButton
                      size="sm"
                      variant="ghost"
                      disabled={busy || index === categories.length - 1}
                      onClick={() => void handleMove(category, "down")}
                      aria-label={`Move ${category.name} down`}
                    >
                      ↓
                    </AdminButton>
                  </>
                )}
                <AdminButton size="sm" variant="ghost" href={`/admin/categories/${category.id}`}>
                  Edit
                </AdminButton>
                {canDelete && (
                  <AdminButton size="sm" variant="ghost" onClick={() => setPendingDelete(category)}>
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
        title={`Delete ${pendingDelete?.name ?? "this category"}?`}
        description="This permanently removes the category. Categories that are still assigned to articles cannot be deleted — reassign those articles first. This cannot be undone."
        confirmLabel="Delete category"
        busy={busy}
      />
    </>
  );
}