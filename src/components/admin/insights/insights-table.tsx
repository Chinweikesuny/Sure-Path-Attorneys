"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { PublishStatus } from "@prisma/client";
import type { ArticleListItem } from "@/lib/admin/insights";
import type { ArticleFormState } from "@/lib/admin/article-form";
import { deleteArticle } from "@/lib/admin/insights-actions";
import { AdminTable, AdminTableRow, AdminTableCell } from "@/components/admin/ui/admin-table";
import { AdminBadge } from "@/components/admin/ui/admin-badge";
import { AdminButton } from "@/components/admin/ui/admin-button";
import { AdminConfirmDialog } from "@/components/admin/ui/admin-confirm-dialog";

export type InsightsTableRow = ArticleListItem & { featured?: boolean };

type InsightsTableProps = {
  articles: InsightsTableRow[];
  canDelete: boolean;
  canPublish: boolean;
};

const STATUS_TONE: Record<PublishStatus, "success" | "neutral" | "warning"> = {
  [PublishStatus.PUBLISHED]: "success",
  [PublishStatus.DRAFT]: "neutral",
  [PublishStatus.ARCHIVED]: "warning",
};

function formatDate(date: Date | string | null): string {
  if (!date) return "—";
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric" }).format(d);
}

export function InsightsTable({ articles, canDelete, canPublish }: InsightsTableProps) {
  const router = useRouter();
  const [pendingDelete, setPendingDelete] = useState<InsightsTableRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirmDelete() {
    if (!pendingDelete) return;
    setBusy(true);
    setError(null);
    const formData = new FormData();
    formData.set("id", pendingDelete.id);
    const result: ArticleFormState = await deleteArticle(formData);
    setBusy(false);
    if (result.ok) {
      setPendingDelete(null);
      router.refresh();
    } else {
      setError(result.error ?? "The article could not be deleted.");
    }
  }

  return (
    <>
      <AdminTable
        headers={["Article", "Author", "Status", "Category", "Published", "Updated", "Actions"]}
        caption="Insights"
      >
        {articles.map((article) => (
          <AdminTableRow key={article.id}>
            <AdminTableCell strong>
              <a href={`/admin/insights/${article.id}`} className="font-medium text-navy-800 hover:underline">
                {article.title}
              </a>
              <div className="text-xs text-ink-faint">{article.slug}</div>
            </AdminTableCell>
            <AdminTableCell>
              <span className="text-xs text-ink-soft">{article.author.name}</span>
            </AdminTableCell>
            <AdminTableCell>
              <AdminBadge tone={STATUS_TONE[article.status]}>
                {article.status === PublishStatus.PUBLISHED
                  ? "Published"
                  : article.status === PublishStatus.DRAFT
                    ? "Draft"
                    : "Archived"}
              </AdminBadge>
              {article.featured && article.status === PublishStatus.PUBLISHED && (
                <div className="mt-1 text-xs text-gold-600">Featured</div>
              )}
            </AdminTableCell>
            <AdminTableCell>
              <span className="text-xs text-ink-soft">{article.category.name}</span>
              {article.tags.length > 0 && (
                <div className="text-xs text-ink-faint">
                  {article.tags.slice(0, 2).map((t) => t.name).join(", ")}
                  {article.tags.length > 2 && ` +${article.tags.length - 2}`}
                </div>
              )}
            </AdminTableCell>
            <AdminTableCell>
              <span className="text-xs text-ink-soft">{formatDate(article.publishedAt)}</span>
            </AdminTableCell>
            <AdminTableCell>
              <span className="text-xs text-ink-soft">{formatDate(article.updatedAt)}</span>
            </AdminTableCell>
            <AdminTableCell>
              <div className="flex items-center gap-2">
                <AdminButton size="sm" variant="ghost" href={`/admin/insights/${article.id}`}>
                  Edit
                </AdminButton>
                {canPublish && article.status !== PublishStatus.PUBLISHED && (
                  <AdminButton size="sm" variant="ghost" href={`/admin/insights/${article.id}?action=publish`}>
                    Publish
                  </AdminButton>
                )}
                {article.status !== PublishStatus.ARCHIVED && (
                  <AdminButton size="sm" variant="ghost" href={`/insights/${article.slug}`} target="_blank" rel="noopener">
                    View
                  </AdminButton>
                )}
                {canDelete && article.status !== PublishStatus.ARCHIVED && (
                  <AdminButton size="sm" variant="ghost" onClick={() => setPendingDelete(article)}>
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
        title={`Delete ${pendingDelete?.title ?? "this article"}?`}
        description="This permanently removes the article from the site. Prefer archiving published content — a hard delete cannot be undone."
        confirmLabel="Delete article"
        busy={busy}
      />
    </>
  );
}