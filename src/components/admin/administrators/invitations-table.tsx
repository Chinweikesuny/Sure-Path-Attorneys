"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AdminRole, AdminStatus } from "@prisma/client";
import type {
  InvitationListItem,
  InvitationStatus,
} from "@/lib/admin/administrators";
import type { AdministratorActionState } from "@/lib/admin/administrators-actions";
import { revokeAdminInvitation } from "@/lib/admin/administrators-actions";
import { ROLE_RANK } from "@/lib/auth/rbac";
import { AdminTable, AdminTableRow, AdminTableCell } from "@/components/admin/ui/admin-table";
import { AdminBadge } from "@/components/admin/ui/admin-badge";
import { AdminButton } from "@/components/admin/ui/admin-button";
import { AdminConfirmDialog } from "@/components/admin/ui/admin-confirm-dialog";

const ROLE_LABELS: Record<AdminRole, string> = {
  SUPER_ADMIN: "Super Admin",
  ADMIN: "Admin",
  EDITOR: "Editor",
  MANAGING_PARTNER: "Managing Partner",
  PARTNER: "Partner",
  SENIOR_ASSOCIATE: "Senior Associate",
  ASSOCIATE: "Associate",
  ADMINISTRATIVE_STAFF: "Administrative Staff",
  TRAINEE_ASSOCIATE: "Trainee Associate",
  LEGAL_USER: "Legal User",
};

const STATUS_TONE: Record<InvitationStatus, "success" | "neutral" | "warning" | "navy"> = {
  PENDING: "success",
  EXPIRED: "neutral",
  REVOKED: "warning",
  ACCEPTED: "navy",
};

const STATUS_LABELS: Record<InvitationStatus, string> = {
  PENDING: "Pending",
  EXPIRED: "Expired",
  REVOKED: "Revoked",
  ACCEPTED: "Accepted",
};

const INVITEE_STATUS_LABELS: Record<AdminStatus, string> = {
  [AdminStatus.ACTIVE]: "Active",
  [AdminStatus.INVITED]: "Invited",
  [AdminStatus.SUSPENDED]: "Suspended",
  [AdminStatus.DISABLED]: "Disabled",
};

type InvitationsTableProps = {
  invitations: InvitationListItem[];
  actorRole: AdminRole;
  /** Whether the actor holds ADMIN_INVITE. */
  canRevoke: boolean;
};

function deriveStatus(
  invitation: InvitationListItem,
): InvitationStatus {
  if (invitation.acceptedAt) return "ACCEPTED";
  if (invitation.revokedAt) return "REVOKED";
  return invitation.expiresAt.getTime() < Date.now() ? "EXPIRED" : "PENDING";
}

function canManageInvitation(actorRole: AdminRole, invitedRole: AdminRole): boolean {
  return ROLE_RANK[actorRole] > ROLE_RANK[invitedRole];
}

function formatDate(date: Date | null): string {
  if (!date) return "—";
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

export function InvitationsTable({
  invitations,
  actorRole,
  canRevoke,
}: InvitationsTableProps) {
  const router = useRouter();
  const [pendingRevoke, setPendingRevoke] = useState<InvitationListItem | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirmRevoke() {
    if (!pendingRevoke) return;
    setBusy(true);
    setError(null);
    const formData = new FormData();
    formData.set("invitationId", pendingRevoke.id);
    const result: AdministratorActionState = await revokeAdminInvitation(formData);
    setBusy(false);
    if (result.ok) {
      setPendingRevoke(null);
      router.refresh();
    } else {
      setError(result.error ?? "The invitation could not be revoked.");
    }
  }

  return (
    <>
      <AdminTable
        headers={["Email", "Role", "Status", "Invited", "Expires", "Inviter", "Actions"]}
        caption="Administrator invitations"
      >
        {invitations.map((invitation) => {
          const status = deriveStatus(invitation);
          const revocable =
            canRevoke &&
            (status === "PENDING" || status === "EXPIRED") &&
            canManageInvitation(actorRole, invitation.role);

          return (
            <AdminTableRow key={invitation.id}>
              <AdminTableCell strong>
                <span className="font-medium text-navy-800">{invitation.email}</span>
                {invitation.inviteeStatus && (
                  <div className="text-xs text-ink-faint">
                    Directory: {INVITEE_STATUS_LABELS[invitation.inviteeStatus]}
                  </div>
                )}
              </AdminTableCell>
              <AdminTableCell>
                <AdminBadge tone="navy">{ROLE_LABELS[invitation.role]}</AdminBadge>
              </AdminTableCell>
              <AdminTableCell>
                <AdminBadge tone={STATUS_TONE[status]}>{STATUS_LABELS[status]}</AdminBadge>
              </AdminTableCell>
              <AdminTableCell>
                <span className="text-xs text-ink-soft">{formatDate(invitation.invitedAt)}</span>
              </AdminTableCell>
              <AdminTableCell>
                <span className="text-xs text-ink-soft">{formatDate(invitation.expiresAt)}</span>
              </AdminTableCell>
              <AdminTableCell>
                <span className="text-xs text-ink-soft">
                  {invitation.inviterName ?? "—"}
                </span>
              </AdminTableCell>
              <AdminTableCell>
                {revocable && (
                  <AdminButton
                    size="sm"
                    variant="ghost"
                    onClick={() => setPendingRevoke(invitation)}
                  >
                    Revoke
                  </AdminButton>
                )}
              </AdminTableCell>
            </AdminTableRow>
          );
        })}
      </AdminTable>

      {error && (
        <div role="alert" className="px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <AdminConfirmDialog
        open={!!pendingRevoke}
        onClose={() => setPendingRevoke(null)}
        onConfirm={() => void confirmRevoke()}
        title={`Revoke invitation for ${pendingRevoke?.email ?? "this email"}?`}
        description="The pending invitation will be invalidated immediately. The invitee will not be able to accept it."
        confirmLabel="Revoke invitation"
        busy={busy}
      />
    </>
  );
}