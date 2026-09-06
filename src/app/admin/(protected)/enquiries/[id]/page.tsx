import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/rbac";
import {
  getEnquiryAdmin,
  getEnquiryAuditLog,
  getAssignableAdmins,
} from "@/lib/admin/enquiries";
import { ENQUIRY_STATUS_LABEL, ENQUIRY_STATUS_TONE } from "@/lib/admin/enquiry-form";
import { followUpOutcome } from "@/lib/admin/analytics-helpers";
import { auditActionLabel } from "@/lib/admin/format";
import {
  AdminPageHeader,
  AdminButton,
  AdminBadge,
  AdminBreadcrumbs,
  AdminCard,
} from "@/components/admin/ui";
import { EnquiryStatusEditor } from "@/components/admin/enquiries/enquiry-status-editor";
import { EnquiryAssignment } from "@/components/admin/enquiries/enquiry-assignment";
import { EnquiryNotes } from "@/components/admin/enquiries/enquiry-notes";
import { EnquiryFollowUp } from "@/components/admin/enquiries/enquiry-follow-up";
import { DeleteEnquiryButton } from "@/components/admin/enquiries/delete-enquiry-button";

export const dynamic = "force-dynamic";

export const metadata = {
  robots: { index: false, follow: false },
};

type Context = { params: Promise<{ id: string }> };

function formatDate(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

export default async function AdminEnquiryDetailPage({ params }: Context) {
  const current = await requirePermission("ENQUIRY_VIEW");
  const { id } = await params;

  const enquiry = await getEnquiryAdmin(id);
  if (!enquiry) notFound();

  const role = current.admin.role;
  const canManage = hasPermission(role, "ENQUIRY_MANAGE");
  const canDelete = hasPermission(role, "ENQUIRY_DELETE");

  const [assignableAdmins, activity] = await Promise.all([
    getAssignableAdmins(),
    getEnquiryAuditLog(id),
  ]);

  return (
    <div className="mx-auto w-full max-w-4xl space-y-8">
      <AdminBreadcrumbs
        items={[
          { label: "Admin", href: "/admin" },
          { label: "Enquiries", href: "/admin/enquiries" },
          { label: enquiry.name },
        ]}
      />

      <AdminPageHeader
        title={enquiry.name}
        description={`Received ${formatDate(enquiry.createdAt)}`}
        action={
          <div className="flex items-center gap-2">
            {canDelete && <DeleteEnquiryButton enquiryId={enquiry.id} name={enquiry.name} />}
            <AdminButton href="/admin/enquiries" variant="secondary" size="sm">
              Back to enquiries
            </AdminButton>
          </div>
        }
      />

      {/* Sub-line: age + follow-up status */}
      <div className="-mt-4 flex flex-wrap items-center gap-2">
        <AdminBadge tone="navy">
          {enquiry.ageDays === 0 ? "Received today" : `${enquiry.ageDays}d old`}
        </AdminBadge>
        {enquiry.followUpAt ? (
          <AdminBadge
            tone={
              followUpOutcome(enquiry.followUpAt) === "overdue"
                ? "danger"
                : followUpOutcome(enquiry.followUpAt) === "due-today"
                  ? "warning"
                  : "gold"
            }
          >
            {followUpOutcome(enquiry.followUpAt) === "overdue"
              ? "Follow-up overdue"
              : followUpOutcome(enquiry.followUpAt) === "due-today"
                ? "Follow-up due today"
                : `Follow-up ${formatDate(enquiry.followUpAt)}`}
          </AdminBadge>
        ) : null}
      </div>

      {/* Enquiry */}
      <AdminCard title="Enquiry">
        <dl className="grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-xs uppercase tracking-[var(--tracking-overline)] text-ink-faint">Name</dt>
            <dd className="mt-1 text-sm text-ink">{enquiry.name}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-[var(--tracking-overline)] text-ink-faint">Email</dt>
            <dd className="mt-1 text-sm text-ink">
              <a href={`mailto:${enquiry.email}`} className="hover:underline">{enquiry.email}</a>
            </dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-[var(--tracking-overline)] text-ink-faint">Phone</dt>
            <dd className="mt-1 text-sm text-ink">{enquiry.phone || "—"}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-[var(--tracking-overline)] text-ink-faint">Subject</dt>
            <dd className="mt-1 text-sm text-ink">{enquiry.subject || "—"}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-[var(--tracking-overline)] text-ink-faint">Source</dt>
            <dd className="mt-1 text-sm text-ink">{enquiry.source || "—"}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-[var(--tracking-overline)] text-ink-faint">Status</dt>
            <dd className="mt-1">
              <AdminBadge tone={ENQUIRY_STATUS_TONE[enquiry.status]}>
                {ENQUIRY_STATUS_LABEL[enquiry.status]}
              </AdminBadge>
            </dd>
          </div>
        </dl>
        <div className="mt-6 border-t border-line pt-5">
          <dt className="text-xs uppercase tracking-[var(--tracking-overline)] text-ink-faint">Message</dt>
          <dd className="mt-2 whitespace-pre-line text-sm leading-relaxed text-ink">
            {enquiry.message}
          </dd>
        </div>
      </AdminCard>

      {/* Workflow */}
      <AdminCard title="Workflow">
        <div className="space-y-5">
          <div>
            <p className="mb-2 text-xs uppercase tracking-[var(--tracking-overline)] text-ink-faint">Status</p>
            {canManage ? (
              <EnquiryStatusEditor enquiryId={enquiry.id} currentStatus={enquiry.status} />
            ) : (
              <p className="text-sm text-ink-soft">
                Current status: {ENQUIRY_STATUS_LABEL[enquiry.status]}
              </p>
            )}
          </div>
          <div>
            <p className="mb-2 text-xs uppercase tracking-[var(--tracking-overline)] text-ink-faint">Assigned to</p>
            {canManage ? (
              <EnquiryAssignment
                enquiryId={enquiry.id}
                currentAssigneeId={enquiry.assignedTo?.id ?? null}
                assignableAdmins={assignableAdmins}
              />
            ) : (
              <p className="text-sm text-ink-soft">{enquiry.assignedTo?.name ?? "Unassigned"}</p>
            )}
          </div>
          <div>
            <p className="mb-2 text-xs uppercase tracking-[var(--tracking-overline)] text-ink-faint">
              Follow-up & contact
            </p>
            {canManage ? (
              <EnquiryFollowUp
                enquiryId={enquiry.id}
                followUpAt={enquiry.followUpAt}
                lastContactedAt={enquiry.lastContactedAt}
              />
            ) : (
              <p className="text-sm text-ink-soft">
                Follow-up: {enquiry.followUpAt ? formatDate(enquiry.followUpAt) : "—"} · Last
                contacted: {enquiry.lastContactedAt ? formatDate(enquiry.lastContactedAt) : "—"}
              </p>
            )}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className="text-xs uppercase tracking-[var(--tracking-overline)] text-ink-faint">Responded</p>
              <p className="mt-1 text-sm text-ink">{enquiry.respondedAt ? formatDate(enquiry.respondedAt) : "—"}</p>
            </div>
            <div>
              <p className="text-xs uppercase tracking-[var(--tracking-overline)] text-ink-faint">Closed</p>
              <p className="mt-1 text-sm text-ink">{enquiry.closedAt ? formatDate(enquiry.closedAt) : "—"}</p>
            </div>
          </div>
        </div>
      </AdminCard>

      {/* Internal notes */}
      <AdminCard
        title="Internal notes"
        description="Visible only to administrators. Never shared with the public."
      >
        <EnquiryNotes enquiryId={enquiry.id} notes={enquiry.notes} canAdd={canManage} />
      </AdminCard>

      {/* Activity */}
      <AdminCard title="Activity" description="Concise audit trail for this enquiry.">
        {activity.length === 0 ? (
          <p className="text-sm text-ink-faint">No recorded activity yet.</p>
        ) : (
          <ul className="divide-y divide-line">
            {activity.map((entry) => (
              <li key={entry.id} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-baseline sm:justify-between">
                <div>
                  <p className="text-sm text-ink">{auditActionLabel(entry.action)}</p>
                  <p className="text-xs text-ink-faint">
                    {entry.actorName ?? "System"} · {formatDate(entry.createdAt)}
                  </p>
                </div>
                <ActivityDetail entry={entry} />
              </li>
            ))}
          </ul>
        )}
      </AdminCard>
    </div>
  );
}

function ActivityDetail({
  entry,
}: {
  entry: {
    action: string;
    assigneeName: string | null;
    metadata: unknown;
  };
}) {
  if (entry.action === "ENQUIRY_STATUS_CHANGED") {
    const meta = entry.metadata as { from?: string; to?: string } | null;
    if (meta?.from && meta?.to) {
      return (
        <span className="shrink-0 text-xs text-ink-soft">
          {ENQUIRY_STATUS_LABEL[meta.from as keyof typeof ENQUIRY_STATUS_LABEL] ?? meta.from} →{" "}
          {ENQUIRY_STATUS_LABEL[meta.to as keyof typeof ENQUIRY_STATUS_LABEL] ?? meta.to}
        </span>
      );
    }
  }
  if (entry.action === "ENQUIRY_ASSIGNED") {
    return (
      <span className="shrink-0 text-xs text-ink-soft">
        {entry.assigneeName ? `Assigned to ${entry.assigneeName}` : "Unassigned"}
      </span>
    );
  }
  return null;
}