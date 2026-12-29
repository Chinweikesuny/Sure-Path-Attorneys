"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AdminRole, AdminStatus } from "@prisma/client";
import type { AdministratorListItem } from "@/lib/admin/administrators";
import type { AdministratorActionState } from "@/lib/admin/administrators-actions";
import {
  changeAdministratorRole,
  updateAdministratorStatus,
} from "@/lib/admin/administrators-actions";
import { ROLE_RANK } from "@/lib/auth/rbac";
import { AdminTable, AdminTableRow, AdminTableCell } from "@/components/admin/ui/admin-table";
import { AdminBadge } from "@/components/admin/ui/admin-badge";
import { AdminButton } from "@/components/admin/ui/admin-button";
import { AdminConfirmDialog } from "@/components/admin/ui/admin-confirm-dialog";
import { AdminDialog } from "@/components/admin/ui/admin-dialog";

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

const STATUS_TONE: Record<AdminStatus, "success" | "neutral" | "warning" | "danger"> = {
  [AdminStatus.ACTIVE]: "success",
  [AdminStatus.INVITED]: "neutral",
  [AdminStatus.SUSPENDED]: "warning",
  [AdminStatus.DISABLED]: "danger",
};

const STATUS_LABELS: Record<AdminStatus, string> = {
  [AdminStatus.ACTIVE]: "Active",
  [AdminStatus.INVITED]: "Invited",
  [AdminStatus.SUSPENDED]: "Suspended",
  [AdminStatus.DISABLED]: "Disabled",
};

type PendingAction =
  | { kind: "role"; target: AdministratorListItem }
  | { kind: "suspend"; target: AdministratorListItem }
  | { kind: "reactivate"; target: AdministratorListItem }
  | { kind: "disable"; target: AdministratorListItem }
  | { kind: "reinstate"; target: AdministratorListItem };

type AdministratorsTableProps = {
  administrators: AdministratorListItem[];
  actorId: string;
  actorRole: AdminRole;
  canEdit: boolean;
  canSuspend: boolean;
  canRemove: boolean;
  manageableRoles: AdminRole[];
};

function canManage(actorRole: AdminRole, targetRole: AdminRole): boolean {
  return ROLE_RANK[actorRole] > ROLE_RANK[targetRole];
}

function formatDate(date: Date | null): string {
  if (!date) return "—";
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

export function AdministratorsTable({
  administrators,
  actorId,
  actorRole,
  canEdit,
  canSuspend,
  canRemove,
  manageableRoles,
}: AdministratorsTableProps) {
  const router = useRouter();
  const [pending, setPending] = useState<PendingAction | null>(null);
  const [newRole, setNewRole] = useState<AdminRole>(AdminRole.EDITOR);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function runAction(formData: FormData) {
    setBusy(true);
    setError(null);
    const result: AdministratorActionState = await updateAdministratorStatus(formData);
    setBusy(false);
    if (result.ok) {
      setPending(null);
      router.refresh();
    } else {
      setError(result.error ?? "The operation could not be completed.");
    }
  }

  function confirmStatus(operation: PendingAction["kind"]) {
    if (!pending) return;
    const formData = new FormData();
    formData.set("targetId", pending.target.id);
    formData.set("operation", operation);
    void runAction(formData);
  }

  async function confirmRoleChange() {
    if (!pending || pending.kind !== "role") return;
    setBusy(true);
    setError(null);
    const formData = new FormData();
    formData.set("targetId", pending.target.id);
    formData.set("role", newRole);
    const result: AdministratorActionState = await changeAdministratorRole(formData);
    setBusy(false);
    if (result.ok) {
      setPending(null);
      router.refresh();
    } else {
      setError(result.error ?? "The role could not be changed.");
    }
  }

  const confirmSpec =
    pending?.kind === "suspend"
      ? {
          title: `Suspend ${pending.target.name}?`,
          description:
            "The administrator will be signed out and kept from signing in until reactivated. Their role and profile are preserved.",
          confirmLabel: "Suspend administrator",
        }
      : pending?.kind === "reactivate"
        ? {
            title: `Reactivate ${pending.target.name}?`,
            description:
              "Restores sign-in access. The administrator will be able to use the console again immediately.",
            confirmLabel: "Reactivate administrator",
          }
        : pending?.kind === "disable"
          ? {
              title: `Disable ${pending.target.name}?`,
              description:
                "Removes this administrator's access permanently (the directory entry is kept). This cannot be reversed through the pending-invitation flow.",
              confirmLabel: "Disable administrator",
            }
          : pending?.kind === "reinstate"
            ? {
                title: `Reinstate ${pending.target.name}?`,
                description:
                  "Restores sign-in access for this administrator and marks the account active again.",
                confirmLabel: "Reinstate administrator",
              }
            : null;

  return (
    <>
      <AdminTable
        headers={["Administrator", "Role", "Status", "Last login", "Created", "Actions"]}
        caption="Administrators"
      >
        {administrators.map((admin) => {
          const isSelf = admin.id === actorId;
          const manageable = canManage(actorRole, admin.role) && !isSelf;
          const canChangeRole = manageable && canEdit;
          const statusActions =
            admin.status === AdminStatus.ACTIVE
              ? [
                  canSuspend && manageable
                    ? { kind: "suspend" as const, label: "Suspend", variant: "ghost" as const }
                    : null,
                  canRemove && manageable
                    ? { kind: "disable" as const, label: "Disable", variant: "ghost" as const }
                    : null,
                ]
              : admin.status === AdminStatus.SUSPENDED
                ? [
                    canSuspend && manageable
                      ? { kind: "reactivate" as const, label: "Reactivate", variant: "ghost" as const }
                      : null,
                    canRemove && manageable
                      ? { kind: "disable" as const, label: "Disable", variant: "ghost" as const }
                      : null,
                  ]
                : admin.status === AdminStatus.DISABLED
                  ? [
                      canRemove && manageable
                        ? { kind: "reinstate" as const, label: "Reinstate", variant: "ghost" as const }
                        : null,
                    ]
                  : [];

          return (
            <AdminTableRow key={admin.id}>
              <AdminTableCell strong>
                <span className="font-medium text-navy-800">{admin.name}</span>
                {isSelf && (
                  <span className="ml-2 text-xs text-gold-600">(you)</span>
                )}
                <div className="text-xs text-ink-faint">{admin.email}</div>
              </AdminTableCell>
              <AdminTableCell>
                <div className="flex items-center gap-1.5">
                  <AdminBadge tone="navy">{ROLE_LABELS[admin.role]}</AdminBadge>
                  {canChangeRole && (
                    <AdminButton
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setNewRole(admin.role);
                        setPending({ kind: "role", target: admin });
                      }}
                    >
                      Change
                    </AdminButton>
                  )}
                </div>
              </AdminTableCell>
              <AdminTableCell>
                <AdminBadge tone={STATUS_TONE[admin.status]}>
                  {STATUS_LABELS[admin.status]}
                </AdminBadge>
                {admin.pendingInvitation && !admin.acceptedAt && (
                  <div className="mt-1 text-xs text-ink-faint">
                    Invitation pending — expires{" "}
                    {formatDate(admin.pendingInvitation.expiresAt)}
                  </div>
                )}
              </AdminTableCell>
              <AdminTableCell>
                <span className="text-xs text-ink-soft">
                  {formatDate(admin.lastLoginAt)}
                </span>
              </AdminTableCell>
              <AdminTableCell>
                <span className="text-xs text-ink-soft">
                  {formatDate(admin.createdAt)}
                </span>
              </AdminTableCell>
              <AdminTableCell>
                <div className="flex flex-wrap items-center gap-1">
                  {statusActions.map((action) =>
                    action ? (
                      <AdminButton
                        key={action.kind}
                        size="sm"
                        variant={action.variant}
                        onClick={() =>
                          setPending({ kind: action.kind, target: admin } as PendingAction)
                        }
                      >
                        {action.label}
                      </AdminButton>
                    ) : null,
                  )}
                </div>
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

      {/* Role change dialog */}
      <AdminDialog
        open={pending?.kind === "role"}
        onClose={() => setPending(null)}
        title={`Change ${pending?.kind === "role" ? pending.target.name : ""}'s role`}
        description={
          pending?.kind === "role"
            ? `Changing the role re-issues the administrator's grants immediately. You can only assign roles ranked below your own.`
            : undefined
        }
        footer={
          <>
            <AdminButton variant="secondary" onClick={() => setPending(null)} disabled={busy}>
              Cancel
            </AdminButton>
            <AdminButton onClick={() => void confirmRoleChange()} disabled={busy}>
              {busy ? "Saving…" : "Save role"}
            </AdminButton>
          </>
        }
      >
        {pending?.kind === "role" && (
          <div className="space-y-3">
            <label htmlFor="role-change-select" className="block text-sm font-medium text-ink">
              New role
            </label>
            <select
              id="role-change-select"
              value={newRole}
              onChange={(event) => setNewRole(event.target.value as AdminRole)}
              className="w-full rounded-[var(--radius-blob)] border border-line bg-paper px-3 py-2.5 text-sm text-ink outline-none focus:border-gold-500"
            >
              {manageableRoles.map((option) => (
                <option key={option} value={option}>
                  {ROLE_LABELS[option]}
                </option>
              ))}
            </select>
            <p className="text-xs text-ink-faint">
              The change takes effect on the administrator&apos;s next action.
            </p>
          </div>
        )}
      </AdminDialog>

      {/* Status confirmation dialog */}
      {confirmSpec && pending && (
        <AdminConfirmDialog
          open={true}
          onClose={() => setPending(null)}
          onConfirm={() => confirmStatus(pending.kind)}
          title={confirmSpec.title}
          description={confirmSpec.description}
          confirmLabel={confirmSpec.confirmLabel}
          busy={busy}
        />
      )}
    </>
  );
}