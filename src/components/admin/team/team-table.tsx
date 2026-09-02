"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { PublishStatus } from "@prisma/client";
import type { TeamListItem } from "@/lib/admin/team";
import type { TeamFormState } from "@/lib/admin/team-form";
import { deleteTeamMember } from "@/lib/admin/team-actions";
import { AdminTable, AdminTableRow, AdminTableCell } from "@/components/admin/ui/admin-table";
import { AdminBadge } from "@/components/admin/ui/admin-badge";
import { AdminButton } from "@/components/admin/ui/admin-button";
import { AdminConfirmDialog } from "@/components/admin/ui/admin-confirm-dialog";

type Row = Omit<TeamListItem, "practiceAreas"> & { practiceAreaNames: string[] };

type TeamTableProps = {
  members: Row[];
  canDelete: boolean;
  canPublish: boolean;
};

const STATUS_TONE: Record<PublishStatus, "success" | "neutral" | "warning"> = {
  [PublishStatus.PUBLISHED]: "success",
  [PublishStatus.DRAFT]: "neutral",
  [PublishStatus.ARCHIVED]: "warning",
};

function formatDate(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric" }).format(d);
}

export function TeamTable({ members, canDelete, canPublish }: TeamTableProps) {
  const router = useRouter();
  const [pendingDelete, setPendingDelete] = useState<Row | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirmDelete() {
    if (!pendingDelete) return;
    setBusy(true);
    setError(null);
    const formData = new FormData();
    formData.set("id", pendingDelete.id);
    const result: TeamFormState = await deleteTeamMember(formData);
    setBusy(false);
    if (result.ok) {
      setPendingDelete(null);
      router.refresh();
    } else {
      setError(result.error ?? "The member could not be deleted.");
    }
  }

  return (
    <>
      <AdminTable
        headers={["Member", "Role", "Status", "Practice areas", "Updated", "Actions"]}
        caption="Team members"
      >
        {members.map((member) => (
          <AdminTableRow key={member.id}>
            <AdminTableCell strong>
              <a href={`/admin/team/${member.id}`} className="font-medium text-navy-800 hover:underline">
                {member.name}
              </a>
              <div className="text-xs text-ink-faint">{member.slug}</div>
            </AdminTableCell>
            <AdminTableCell>
              {member.title}
              {member.position && member.position !== member.title && (
                <div className="text-xs text-ink-faint">{member.position}</div>
              )}
            </AdminTableCell>
            <AdminTableCell>
              <AdminBadge tone={STATUS_TONE[member.status]}>
                {member.status === PublishStatus.PUBLISHED ? "Published" : member.status === PublishStatus.DRAFT ? "Draft" : "Archived"}
              </AdminBadge>
              {member.featured && member.status === PublishStatus.PUBLISHED && (
                <div className="mt-1 text-xs text-gold-600">Featured</div>
              )}
            </AdminTableCell>
            <AdminTableCell>
              {member.practiceAreaNames.length === 0 ? (
                <span className="text-xs text-ink-faint">—</span>
              ) : (
                <span className="text-xs text-ink-soft">
                  {member.practiceAreaNames.slice(0, 2).join(", ")}
                  {member.practiceAreaNames.length > 2 && ` +${member.practiceAreaNames.length - 2}`}
                </span>
              )}
            </AdminTableCell>
            <AdminTableCell>
              <span className="text-xs text-ink-soft">{formatDate(member.updatedAt)}</span>
            </AdminTableCell>
            <AdminTableCell>
              <div className="flex items-center gap-2">
                <AdminButton
                  size="sm"
                  variant="ghost"
                  href={`/admin/team/${member.id}`}
                >
                  Edit
                </AdminButton>
                {canPublish && member.status !== PublishStatus.PUBLISHED && (
                  <AdminButton size="sm" variant="ghost" href={`/admin/team/${member.id}?action=publish`}>
                    Publish
                  </AdminButton>
                )}
                {canDelete && member.status !== PublishStatus.ARCHIVED && (
                  <AdminButton
                    size="sm"
                    variant="ghost"
                    onClick={() => setPendingDelete(member)}
                  >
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
        title={`Delete ${pendingDelete?.name ?? "this member"}?`}
        description="This permanently removes the profile. If the member is linked to existing insights, the delete will be blocked and you should archive instead."
        confirmLabel="Delete member"
        busy={busy}
      />
    </>
  );
}