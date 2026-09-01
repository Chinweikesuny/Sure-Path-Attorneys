import { requireAdmin } from "@/lib/auth/session";
import { rolePermissions } from "@/lib/auth/rbac";

export default async function AdminDashboardPage() {
  const current = await requireAdmin();
  const permissions = rolePermissions(current.admin.role);

  return (
    <div className="space-y-8">
      <div>
        <p className="text-xs uppercase tracking-[var(--tracking-overline)] text-gold-600">
          Admin console
        </p>
        <h1 className="mt-2 font-serif text-3xl text-navy-900">
          Welcome, {current.admin.name.split(" ")[0] || "Administrator"}.
        </h1>
        <p className="mt-3 max-w-2xl text-[0.9375rem] text-ink-soft">
          This is the Phase 4 administration foundation: Google authentication,
          server-side authorization and role/permission enforcement are live.
          The content-management dashboard (CMS) arrives in Phase 5.
        </p>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        <div className="rounded-[var(--radius-blob)] border border-line bg-paper p-6">
          <p className="text-xs uppercase tracking-[var(--tracking-overline)] text-ink-faint">
            Role
          </p>
          <p className="mt-2 font-serif text-2xl text-navy-900">{current.admin.role}</p>
          <p className="mt-1 text-sm text-ink-faint">
            {current.admin.status === "ACTIVE" ? "Active administrator" : current.admin.status}
          </p>
        </div>
        <div className="rounded-[var(--radius-blob)] border border-line bg-paper p-6">
          <p className="text-xs uppercase tracking-[var(--tracking-overline)] text-ink-faint">
            Account
          </p>
          <p className="mt-2 font-serif text-2xl text-navy-900">
            {(current.admin.role ?? "—").charAt(0)}
          </p>
          <p className="mt-1 break-all text-sm text-ink-faint">{current.admin.email}</p>
        </div>
        <div className="rounded-[var(--radius-blob)] border border-line bg-paper p-6">
          <p className="text-xs uppercase tracking-[var(--tracking-overline)] text-ink-faint">
            Permissions
          </p>
          <p className="mt-2 font-serif text-2xl text-navy-900">{permissions.length}</p>
          <p className="mt-1 text-sm text-ink-faint">
            Granted by the {current.admin.role} role definition
          </p>
        </div>
      </div>

      <div className="rounded-[var(--radius-blob)] border border-line bg-paper p-6">
        <h2 className="font-serif text-lg text-navy-900">Security model</h2>
        <ul className="mt-3 grid gap-2 text-sm text-ink-soft sm:grid-cols-2">
          <li>· Google OAuth only — no password login, no self-registration</li>
          <li>· Authorization enforced server-side on every request</li>
          <li>· Status checked live — suspension revokes access immediately</li>
          <li>· Audit events recorded for administrator actions</li>
          <li>· Privilege escalation blocked by role hierarchy checks</li>
          <li>· Bootstrap Super Admin via environment token</li>
        </ul>
      </div>
    </div>
  );
}