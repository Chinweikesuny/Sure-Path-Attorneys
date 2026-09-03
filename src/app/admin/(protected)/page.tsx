import { requireAdmin } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/rbac";
import { getDashboardStats, getRecentActivity } from "@/lib/admin/dashboard";
import {
  auditActionLabel,
  auditEntityLabel,
  formatRelativeTime,
} from "@/lib/admin/format";
import { AdminCard } from "@/components/admin/ui/admin-card";
import { AdminStat } from "@/components/admin/ui/admin-stat";
import { AdminBadge } from "@/components/admin/ui/admin-badge";
import { AdminEmptyState } from "@/components/admin/ui/admin-empty-state";
import { AdminButton } from "@/components/admin/ui/admin-button";

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

type QuickAction = {
  label: string;
  href: string;
  permission: "TEAM_CREATE" | "INSIGHT_CREATE" | "REPORT_CREATE" | "CAREER_CREATE";
};

const QUICK_ACTIONS: QuickAction[] = [
  { label: "Add Team Member", href: "/admin/team/new", permission: "TEAM_CREATE" },
  { label: "Create Insight", href: "/admin/insights", permission: "INSIGHT_CREATE" },
  { label: "Create Monthly Report", href: "/admin/reports", permission: "REPORT_CREATE" },
  { label: "Add Career Vacancy", href: "/admin/careers", permission: "CAREER_CREATE" },
];

export const dynamic = "force-dynamic";

export default async function AdminDashboardPage() {
  const current = await requireAdmin();
  const role = current.admin.role;
  const firstName = current.admin.name.split(/\s+/)[0] || "Administrator";

  const [stats, activity] = await Promise.all([
    getDashboardStats(),
    getRecentActivity(6),
  ]);

  const visibleActions = QUICK_ACTIONS.filter((action) =>
    hasPermission(role, action.permission),
  );

  return (
    <div className="mx-auto w-full max-w-6xl space-y-8">
      {/* Welcome */}
      <div>
        <p className="text-xs uppercase tracking-[var(--tracking-overline)] text-gold-600">
          Overview
        </p>
        <h1 className="mt-2 font-serif text-2xl text-navy-900 sm:text-[1.75rem]">
          {greeting()}, {firstName}.
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-soft">
          This is the administrative console for Sure Path Attorneys. Content
          management modules are being built in the CMS phases; the shell and
          live database overview below are operational now.
        </p>
      </div>

      {/* Statistics */}
      <section aria-label="Content overview">
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
          <AdminStat label="Published insights" value={stats.insightsPublished} />
          <AdminStat label="Draft insights" value={stats.insightsDraft} />
          <AdminStat label="Team members" value={stats.teamMembers} />
          <AdminStat label="Practice areas" value={stats.practiceAreas} />
          <AdminStat label="Monthly reports" value={stats.monthlyReports} />
          <AdminStat label="Open careers" value={stats.openCareers} />
          <AdminStat label="Total applications" value={stats.totalApplications} />
          <AdminStat label="Pending review" value={stats.pendingApplications} />
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Recent activity */}
        <AdminCard
          title="Recent activity"
          description="Administrative actions from the audit trail"
          className="lg:col-span-2"
          flush
        >
          {activity.length === 0 ? (
            <div className="p-5">
              <AdminEmptyState
                title="No activity yet"
                description="Administrative actions will appear here as they are recorded in the audit log."
              />
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {activity.map((entry) => (
                <li key={entry.id} className="flex items-start justify-between gap-4 px-5 py-3.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm text-ink">
                      <span className="font-medium">{auditActionLabel(entry.action)}</span>
                      <span className="text-ink-faint"> · {auditEntityLabel(entry.entityType)}</span>
                    </p>
                    <p className="mt-0.5 text-xs text-ink-faint">
                      {entry.actorName ?? "System"}
                    </p>
                  </div>
                  <span className="shrink-0 text-xs text-ink-faint">
                    {formatRelativeTime(entry.createdAt.toISOString())}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </AdminCard>

        {/* Status + quick actions */}
        <div className="space-y-6">
          <AdminCard title="Quick actions">
            <ul className="space-y-2">
              {visibleActions.length === 0 ? (
                <li className="text-sm text-ink-faint">
                  No content actions are available to your role.
                </li>
              ) : (
                visibleActions.map((action) => (
                  <li key={action.label}>
                    <AdminButton
                      href={action.href}
                      variant="secondary"
                      size="sm"
                      className="w-full justify-between"
                    >
                      <span>{action.label}</span>
                      <span aria-hidden="true">→</span>
                    </AdminButton>
                  </li>
                ))
              )}
            </ul>
            <p className="mt-3 text-xs text-ink-soft">
              These open the module which arrives in the next CMS phase.
            </p>
          </AdminCard>

          <AdminCard title="System status">
            <ul className="space-y-3 text-sm">
              <li className="flex items-center justify-between">
                <span className="text-ink-soft">Database</span>
                <AdminBadge tone="success">Connected</AdminBadge>
              </li>
              <li className="flex items-center justify-between">
                <span className="text-ink-soft">Authentication</span>
                <AdminBadge tone="success">Operational</AdminBadge>
              </li>
              <li className="flex items-center justify-between">
                <span className="text-ink-soft">Signed in as</span>
                <span className="text-xs text-ink-faint">{current.admin.role}</span>
              </li>
            </ul>
          </AdminCard>
        </div>
      </div>
    </div>
  );
}