"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { PublishStatus } from "@prisma/client";
import type { PracticeAreaListItem } from "@/lib/admin/practice-areas";
import type { PracticeAreaFormState } from "@/lib/admin/practice-area-form";
import { deletePracticeArea, publishPracticeArea } from "@/lib/admin/practice-area-actions";
import { AdminTable, AdminTableRow, AdminTableCell } from "@/components/admin/ui/admin-table";
import { AdminBadge } from "@/components/admin/ui/admin-badge";
import { AdminButton } from "@/components/admin/ui/admin-button";
import { AdminConfirmDialog } from "@/components/admin/ui/admin-confirm-dialog";

type PracticeAreasTableProps = {
  areas: PracticeAreaListItem[];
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

export function PracticeAreasTable({ areas, canDelete, canPublish }: PracticeAreasTableProps) {
  const router = useRouter();
  const [pendingDelete, setPendingDelete] = useState<PracticeAreaListItem | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirmDelete() {
    if (!pendingDelete) return;
    setBusy(true);
    setError(null);
    const formData = new FormData();
    formData.set("id", pendingDelete.id);
    const result: PracticeAreaFormState = await deletePracticeArea(formData);
    setBusy(false);
    if (result.ok) {
      setPendingDelete(null);
      router.refresh();
    } else {
      setError(result.error ?? "The practice area could not be deleted.");
    }
  }

  async function handlePublish(area: PracticeAreaListItem) {
    setBusy(true);
    setError(null);
    const formData = new FormData();
    formData.set("id", area.id);
    const result: PracticeAreaFormState = await publishPracticeArea(formData);
    setBusy(false);
    if (result.ok) {
      router.refresh();
    } else {
      setError(result.error ?? "The practice area could not be published.");
    }
  }

  return (
    <>
      <AdminTable
        headers={["Practice area", "Status", "Order", "Profiles", "Updated", "Actions"]}
        caption="Practice areas"
      >
        {areas.map((area) => (
          <AdminTableRow key={area.id}>
            <AdminTableCell strong>
              <a href={`/admin/practice-areas/${area.id}`} className="font-medium text-navy-800 hover:underline">
                {area.name}
              </a>
              <div className="flex items-center gap-2 text-xs text-ink-faint">
                <span>{area.slug}</span>
                {area.provisional && (
                  <AdminBadge tone="warning">Provisional</AdminBadge>
                )}
              </div>
            </AdminTableCell>
            <AdminTableCell>
              <AdminBadge tone={STATUS_TONE[area.status]}>
                {area.status === PublishStatus.PUBLISHED
                  ? "Published"
                  : area.status === PublishStatus.DRAFT
                    ? "Draft"
                    : "Archived"}
              </AdminBadge>
            </AdminTableCell>
            <AdminTableCell>
              <span className="text-xs text-ink-soft">{area.order}</span>
            </AdminTableCell>
            <AdminTableCell>
              <span className="text-xs text-ink-soft">{area.memberCount}</span>
            </AdminTableCell>
            <AdminTableCell>
              <span className="text-xs text-ink-soft">{formatDate(area.updatedAt)}</span>
            </AdminTableCell>
            <AdminTableCell>
              <div className="flex items-center gap-2">
                <AdminButton size="sm" variant="ghost" href={`/admin/practice-areas/${area.id}`}>
                  Edit
                </AdminButton>
                {canPublish && area.status !== PublishStatus.PUBLISHED && (
                  <AdminButton size="sm" variant="ghost" onClick={() => void handlePublish(area)}>
                    Publish
                  </AdminButton>
                )}
                {area.status === PublishStatus.PUBLISHED ? (
                  <AdminButton size="sm" variant="ghost" href={`/practice-areas/${area.slug}`} target="_blank" rel="noopener">
                    View
                  </AdminButton>
                ) : (
                  <AdminButton size="sm" variant="ghost" href={`/admin/practice-areas/preview/${area.slug}`} target="_blank" rel="noopener">
                    Preview
                  </AdminButton>
                )}
                {canDelete && area.status !== PublishStatus.ARCHIVED && (
                  <AdminButton size="sm" variant="ghost" onClick={() => setPendingDelete(area)}>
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
        title={`Delete ${pendingDelete?.name ?? "this practice area"}?`}
        description="This permanently removes the area from the site. Areas linked to team profiles cannot be deleted — prefer archiving. A hard delete cannot be undone."
        confirmLabel="Delete area"
        busy={busy}
      />
    </>
  );
}