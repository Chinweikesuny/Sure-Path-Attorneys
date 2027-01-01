"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AdminRole } from "@prisma/client";
import { AdminDialog } from "@/components/admin/ui/admin-dialog";
import { AdminButton } from "@/components/admin/ui/admin-button";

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

const ROLE_HINTS: Record<AdminRole, string> = {
  SUPER_ADMIN: "Full administrative control, including security surfaces.",
  ADMIN: "Full Legal Operations authority (edit and delete any record) plus website CMS administration, user management and audit log.",
  EDITOR: "Content management only; cannot administer or manage security.",
  MANAGING_PARTNER: "No CMS access. Edit and delete any matter, diary event, task or directory record in Legal Operations.",
  PARTNER: "No CMS access. Create matters and edit/delete matters you created and related entries; firm-wide matter viewing.",
  SENIOR_ASSOCIATE: "Legal Operations access with no CMS; permissions follow this role or a linked Legal Staff profile if higher.",
  ASSOCIATE: "Legal Operations access with no CMS; permissions follow this role or a linked Legal Staff profile if higher.",
  ADMINISTRATIVE_STAFF: "Limited Legal Operations access by default; link a Legal Staff profile to grant a specific staff role.",
  TRAINEE_ASSOCIATE: "Trainee Legal Operations access with no CMS; permissions follow this role or a linked Legal Staff profile.",
  LEGAL_USER: "No CMS access. Legal Operations permissions are determined by the linked internal staff role.",
};

const INVITE_REASONS: Record<string, string> = {
  INVALID_EMAIL: "Enter a valid email address.",
  ALREADY_ADMIN: "This email address is already an active administrator.",
  ADMIN_SUSPENDED:
    "This email belongs to a suspended administrator and cannot be invited.",
  ADMIN_DISABLED:
    "This email belongs to a disabled administrator and cannot be invited.",
  FORBIDDEN_ROLE: "You cannot invite administrators with that role.",
  ACTOR_NOT_FOUND: "Your access could not be verified. Please sign in again.",
};

type InviteDialogProps = {
  /** Roles the current administrator is allowed to invite (server-derived). */
  manageableRoles: AdminRole[];
};

type InviteState =
  | { type: "closed" }
  | { type: "open" }
  | { type: "submitting" }
  | { type: "success"; token: string; email: string; role: AdminRole; expiresAt: string }
  | { type: "error"; message: string };

export function InviteDialog({ manageableRoles }: InviteDialogProps) {
  const router = useRouter();
  const [state, setState] = useState<InviteState>({ type: "closed" });
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<AdminRole>(manageableRoles[0] ?? AdminRole.EDITOR);
  const [copied, setCopied] = useState(false);

  const open =
    state.type === "open" ||
    state.type === "submitting" ||
    state.type === "success" ||
    state.type === "error";

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setState({ type: "submitting" });
    const response = await fetch("/api/admin/invitations", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: email.trim(), role }),
    });

    if (response.ok) {
      const data = (await response.json()) as {
        token: string;
        email: string;
        role: AdminRole;
        expiresAt: string;
      };
      setCopied(false);
      setState({
        type: "success",
        token: data.token,
        email: data.email,
        role: data.role,
        expiresAt: data.expiresAt,
      });
      router.refresh();
      return;
    }

    const data = (await response.json().catch(() => null)) as
      | { error?: string }
      | null;
    const message = data?.error
      ? (INVITE_REASONS[data.error] ?? data.error)
      : "The invitation could not be created.";
    setState({ type: "error", message });
  }

  async function copyToken() {
    if (state.type !== "success") return;
    try {
      await navigator.clipboard.writeText(state.token);
      setCopied(true);
    } catch {
      // Clipboard unavailable (e.g. insecure context) — the token stays
      // visible for manual selection/copy.
    }
  }

  function close() {
    setState({ type: "closed" });
  }

  return (
    <>
      <AdminButton size="sm" onClick={() => setState({ type: "open" })}>
        <span aria-hidden="true">+</span> Invite user
      </AdminButton>

      <AdminDialog
        open={open}
        onClose={close}
        title="Invite a user"
        description="Creates a single-use invitation link for the email address. The token is shown once and must be delivered out-of-band — email delivery is not wired up yet."
      >
        {state.type === "success" ? (
          <div className="space-y-4">
            <p>Invitation created for {state.email}.</p>
            <div className="rounded-[var(--radius-blob)] border border-line bg-sand/60 p-3">
              <p className="mb-1 text-xs uppercase tracking-[var(--tracking-overline)] text-ink-faint">
                Invitation token (shown once)
              </p>
              <code className="block break-all font-mono text-sm text-navy-800">
                {state.token}
              </code>
              <AdminButton
                size="sm"
                variant="secondary"
                className="mt-3"
                onClick={() => void copyToken()}
              >
                {copied ? "Copied" : "Copy token"}
              </AdminButton>
            </div>
            <p className="text-xs text-ink-faint">
              Expires {new Date(state.expiresAt).toLocaleString("en-GB")}. The
              invitee signs in with Google using the invited email address, then
              pastes this token at the acceptance page.
            </p>
            <p className="text-xs">
              Use the same email to send a fresh invitation later — this will
              revoke any still-pending invitation for that address.
            </p>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <div>
              <label htmlFor="invite-email" className="mb-1.5 block text-sm font-medium text-ink">
                Email address
              </label>
              <input
                id="invite-email"
                type="email"
                required
                autoComplete="off"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="name@example.com"
                className="w-full rounded-[var(--radius-blob)] border border-line bg-paper px-3.5 py-2.5 text-sm text-ink outline-none placeholder:text-ink-faint focus:border-gold-500"
              />
            </div>
            <div>
              <label htmlFor="invite-role" className="mb-1.5 block text-sm font-medium text-ink">
                Role
              </label>
              <select
                id="invite-role"
                value={role}
                onChange={(event) => setRole(event.target.value as AdminRole)}
                className="w-full rounded-[var(--radius-blob)] border border-line bg-paper px-3 py-2.5 text-sm text-ink outline-none focus:border-gold-500"
              >
                {manageableRoles.map((option) => (
                  <option key={option} value={option}>
                    {ROLE_LABELS[option]}
                  </option>
                ))}
              </select>
              <p className="mt-1.5 text-xs text-ink-faint">{ROLE_HINTS[role]}</p>
            </div>
            {state.type === "error" && (
              <p role="alert" className="text-sm text-red-700">
                {state.message}
              </p>
            )}
            <AdminButton type="submit" disabled={state.type === "submitting"} className="w-full">
              {state.type === "submitting" ? "Sending invitation…" : "Send invitation"}
            </AdminButton>
          </form>
        )}
      </AdminDialog>
    </>
  );
}