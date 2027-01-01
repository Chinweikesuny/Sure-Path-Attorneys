import { requirePermission } from "@/lib/auth/session";
import { hasPermission, canManageRole } from "@/lib/auth/rbac";
import { AdminRole, AdminStatus } from "@prisma/client";
import {
  listAdministrators,
  listInvitations,
  type AdministratorSort,
  type InvitationStatus,
} from "@/lib/admin/administrators";
import {
  AdminPageHeader,
  AdminCard,
  AdminEmptyState,
} from "@/components/admin/ui";
import { AdminFilterBar } from "@/components/admin/admin-filter-bar";
import { AdministratorsTable } from "@/components/admin/administrators/administrators-table";
import { InvitationsTable } from "@/components/admin/administrators/invitations-table";
import { InviteDialog } from "@/components/admin/administrators/invite-dialog";

export const dynamic = "force-dynamic";

export const metadata = {
  robots: { index: false, follow: false },
};

const ALL_ROLES = [
  AdminRole.SUPER_ADMIN,
  AdminRole.ADMIN,
  AdminRole.EDITOR,
  AdminRole.MANAGING_PARTNER,
  AdminRole.PARTNER,
  AdminRole.SENIOR_ASSOCIATE,
  AdminRole.ASSOCIATE,
  AdminRole.TRAINEE_ASSOCIATE,
  AdminRole.ADMINISTRATIVE_STAFF,
  AdminRole.LEGAL_USER,
] as const;

const ROLE_LABELS: Record<AdminRole, string> = {
  [AdminRole.SUPER_ADMIN]: "Super Admin",
  [AdminRole.ADMIN]: "Admin",
  [AdminRole.EDITOR]: "Editor",
  [AdminRole.MANAGING_PARTNER]: "Managing Partner",
  [AdminRole.PARTNER]: "Partner",
  [AdminRole.SENIOR_ASSOCIATE]: "Senior Associate",
  [AdminRole.ASSOCIATE]: "Associate",
  [AdminRole.ADMINISTRATIVE_STAFF]: "Administrative Staff",
  [AdminRole.TRAINEE_ASSOCIATE]: "Trainee Associate",
  [AdminRole.LEGAL_USER]: "Legal User",
};

const STATUS_LABELS: Record<AdminStatus, string> = {
  [AdminStatus.INVITED]: "Invited",
  [AdminStatus.ACTIVE]: "Active",
  [AdminStatus.SUSPENDED]: "Suspended",
  [AdminStatus.DISABLED]: "Disabled",
};

const INVITATION_STATUS_LABELS: Record<InvitationStatus, string> = {
  PENDING: "Pending",
  EXPIRED: "Expired",
  REVOKED: "Revoked",
  ACCEPTED: "Accepted",
};

const SORTS: { value: AdministratorSort; label: string }[] = [
  { value: "name-asc", label: "Name (A–Z)" },
  { value: "role-asc", label: "Role" },
  { value: "last-login-desc", label: "Recently logged in" },
  { value: "created-desc", label: "Recently created" },
];

type AdministratorsSearchParams = Promise<
  | {
      q?: string | string[];
      status?: string | string[];
      role?: string | string[];
      sort?: string;
      page?: string | string[];
      iq?: string | string[];
      istatus?: string | string[];
      ipage?: string | string[];
    }
  | undefined
>;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function AdminAdministratorsPage({
  searchParams,
}: {
  searchParams: AdministratorsSearchParams;
}) {
  const current = await requirePermission("ADMIN_VIEW");
  const actorRole = current.admin.role;

  const canInvite = hasPermission(actorRole, "ADMIN_INVITE");
  const canEdit = hasPermission(actorRole, "ADMIN_EDIT");
  const canSuspend = hasPermission(actorRole, "ADMIN_SUSPEND");
  const canRemove = hasPermission(actorRole, "ADMIN_REMOVE");

  // Roles this administrator may manage (used for invite + role-change options).
  const manageableRoles = ALL_ROLES.filter((role) => canManageRole(actorRole, role));

  const params = await searchParams;

  const q = first(params?.q) ?? "";
  const statusRaw = first(params?.status) ?? "";
  const status = Object.values(AdminStatus).includes(statusRaw as AdminStatus)
    ? (statusRaw as AdminStatus)
    : undefined;
  const roleRaw = first(params?.role) ?? "";
  const role = Object.values(AdminRole).includes(roleRaw as AdminRole)
    ? (roleRaw as AdminRole)
    : undefined;
  const sort = SORTS.some((s) => s.value === params?.sort)
    ? (params!.sort as AdministratorSort)
    : "name-asc";
  const page = Math.max(
    1,
    Number.parseInt(first(params?.page) ?? "1", 10) || 1,
  );

  const iq = first(params?.iq) ?? "";
  const istatusRaw = first(params?.istatus) ?? "";
  const istatus = (
    ["PENDING", "EXPIRED", "REVOKED", "ACCEPTED"] as string[]
  ).includes(istatusRaw)
    ? (istatusRaw as InvitationStatus)
    : undefined;
  const ipage = Math.max(
    1,
    Number.parseInt(first(params?.ipage) ?? "1", 10) || 1,
  );

  const [
    { administrators, total: adminTotal, page: adminPage, pageSize: adminPageSize },
    { invitations, total: inviteTotal, page: invitePage, pageSize: invitePageSize },
  ] = await Promise.all([
    listAdministrators({ q, status, role, sort, page }),
    listInvitations({ q: iq, status: istatus, page: ipage }),
  ]);

  const adminTotalPages = Math.max(1, Math.ceil(adminTotal / adminPageSize));
  const inviteTotalPages = Math.max(1, Math.ceil(inviteTotal / invitePageSize));

  return (
    <div className="mx-auto w-full max-w-6xl space-y-10">
      <AdminPageHeader
        title="Administrators"
        description="Manage the administrator directory, roles, status and invitations. Changes apply immediately and are audit-logged."
        action={
          canInvite && manageableRoles.length > 0 ? (
            <InviteDialog manageableRoles={manageableRoles} />
          ) : undefined
        }
      />

      {/* Administrator directory */}
      <div className="space-y-5">
        <AdminFilterBar
          searchPlaceholder="Search by name or email…"
          searchDefaultValue={q}
          selects={[
            {
              name: "status",
              label: "Status",
              defaultValue: status ?? "",
              options: [
                { value: "", label: "All statuses" },
                ...Object.values(AdminStatus).map((value) => ({
                  value,
                  label: STATUS_LABELS[value],
                })),
              ],
            },
            {
              name: "role",
              label: "Role",
              defaultValue: role ?? "",
              options: [
                { value: "", label: "All roles" },
                ...ALL_ROLES.map((value) => ({
                  value,
                  label: ROLE_LABELS[value],
                })),
              ],
            },
            {
              name: "sort",
              label: "Sort",
              defaultValue: sort,
              options: SORTS.map((s) => ({ value: s.value, label: s.label })),
            },
          ]}
        />

        <p className="text-xs text-ink-faint">
          {adminTotal} {adminTotal === 1 ? "administrator" : "administrators"}
        </p>

        {administrators.length === 0 ? (
          <AdminEmptyState
            title={q || status || role ? "No administrators match" : "No administrators yet"}
            description={
              q || status || role
                ? "Try adjusting your search or filters."
                : "Invite your first administrator to share console access."
            }
            action={
              canInvite && manageableRoles.length > 0 ? (
                <InviteDialog manageableRoles={manageableRoles} />
              ) : undefined
            }
          />
        ) : (
          <AdminCard flush className="overflow-hidden">
            <AdministratorsTable
              administrators={administrators}
              actorId={current.admin.id}
              actorRole={actorRole}
              canEdit={canEdit}
              canSuspend={canSuspend}
              canRemove={canRemove}
              manageableRoles={manageableRoles}
            />
          </AdminCard>
        )}

        {adminTotalPages > 1 && (
          <nav
            aria-label="Administrator pagination"
            className="flex items-center justify-between border-t border-line pt-6 text-sm"
          >
            <span className="text-xs text-ink-faint">
              Page {adminPage} of {adminTotalPages}
            </span>
            <div className="flex gap-2">
              {adminPage > 1 && (
                <a
                  href={`/admin/administrators?${qs({ q, status, role, sort, page: adminPage - 1, iq, istatus, ipage })}`}
                  className="rounded-[var(--radius-blob)] border border-line bg-paper px-3 py-1.5 text-sm text-ink-soft transition-colors hover:border-navy-800 hover:text-navy-800"
                >
                  ← Previous
                </a>
              )}
              {adminPage < adminTotalPages && (
                <a
                  href={`/admin/administrators?${qs({ q, status, role, sort, page: adminPage + 1, iq, istatus, ipage })}`}
                  className="rounded-[var(--radius-blob)] border border-line bg-paper px-3 py-1.5 text-sm text-ink-soft transition-colors hover:border-navy-800 hover:text-navy-800"
                >
                  Next →
                </a>
              )}
            </div>
          </nav>
        )}
      </div>

      {/* Invitations */}
      <AdminCard
        title="Invitations"
        description="Single-use invitations and their lifecycle state. Revoking invalidates the invitation immediately."
      >
        <div className="flex flex-col gap-5">
          <AdminFilterBar
            searchName="iq"
            searchPlaceholder="Search invitations by email…"
            searchDefaultValue={iq}
            selects={[
              {
                name: "istatus",
                label: "Invitation status",
                defaultValue: istatus ?? "",
                options: [
                  { value: "", label: "All invitations" },
                  ...(["PENDING", "EXPIRED", "REVOKED", "ACCEPTED"] as InvitationStatus[]).map(
                    (value) => ({
                      value,
                      label: INVITATION_STATUS_LABELS[value],
                    }),
                  ),
                ],
              },
            ]}
          />

          {invitations.length === 0 ? (
            <div className="py-6 text-sm text-ink-faint">
              {iq || istatus
                ? "No invitations match your search or filters."
                : "No invitations yet. Invite an administrator from the button above."}
            </div>
          ) : (
            <InvitationsTable
              invitations={invitations}
              actorRole={actorRole}
              canRevoke={canInvite}
            />
          )}

          {inviteTotalPages > 1 && (
            <nav
              aria-label="Invitation pagination"
              className="flex items-center justify-between border-t border-line pt-6 text-sm"
            >
              <span className="text-xs text-ink-faint">
                Page {invitePage} of {inviteTotalPages}
              </span>
              <div className="flex gap-2">
                {invitePage > 1 && (
                  <a
                    href={`/admin/administrators?${qs({ q, status, role, sort, page, iq, istatus, ipage: invitePage - 1 })}`}
                    className="rounded-[var(--radius-blob)] border border-line bg-paper px-3 py-1.5 text-sm text-ink-soft transition-colors hover:border-navy-800 hover:text-navy-800"
                  >
                    ← Previous
                  </a>
                )}
                {invitePage < inviteTotalPages && (
                  <a
                    href={`/admin/administrators?${qs({ q, status, role, sort, page, iq, istatus, ipage: invitePage + 1 })}`}
                    className="rounded-[var(--radius-blob)] border border-line bg-paper px-3 py-1.5 text-sm text-ink-soft transition-colors hover:border-navy-800 hover:text-navy-800"
                  >
                    Next →
                  </a>
                )}
              </div>
            </nav>
          )}
        </div>
      </AdminCard>
    </div>
  );
}

function qs(
  params: Record<string, string | number | undefined>,
): string {
  const sp = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") sp.set(key, String(value));
  }
  return sp.toString();
}