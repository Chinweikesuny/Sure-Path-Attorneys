import { requirePermission } from "@/lib/auth/session";
import {
  listAuditEvents,
  parseAuditDate,
  AUDIT_ACTIONS,
  AUDIT_ENTITY_TYPES,
  type AuditLogFilter,
  type AuditLogPage,
} from "@/lib/admin/audit";
import { auditActionLabel, auditEntityLabel } from "@/lib/admin/format";
import {
  AdminPageHeader,
  AdminCard,
  AdminEmptyState,
} from "@/components/admin/ui";
import { AdminFilterBar } from "@/components/admin/admin-filter-bar";
import { AuditLogTable } from "@/components/admin/audit/audit-log-table";

export const dynamic = "force-dynamic";

export const metadata = {
  robots: { index: false, follow: false },
};

type AuditSearchParams = Promise<
  | {
      q?: string | string[];
      action?: string | string[];
      entityType?: string | string[];
      from?: string | string[];
      to?: string | string[];
      page?: string | string[];
    }
  | undefined
>;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/**
 * Clamps an out-of-range page request to the last available page so the UI
 * never renders invalid page numbers or a misleading empty state.
 */
async function resolvePage(
  requested: number,
  filter: AuditLogFilter,
): Promise<AuditLogPage> {
  const result = await listAuditEvents({ ...filter, page: requested });
  const totalPages = Math.max(1, Math.ceil(result.total / result.pageSize));
  const safePage = Math.min(requested, totalPages);
  if (safePage === result.page) return result;
  return listAuditEvents({ ...filter, page: safePage });
}

export default async function AdminAuditPage({
  searchParams,
}: {
  searchParams: AuditSearchParams;
}) {
  await requirePermission("AUDIT_VIEW");

  const params = await searchParams;

  const q = first(params?.q) ?? "";
  const actionRaw = first(params?.action) ?? "";
  const action = (AUDIT_ACTIONS as readonly string[]).includes(actionRaw)
    ? actionRaw
    : "";
  const entityTypeRaw = first(params?.entityType) ?? "";
  const entityType = (AUDIT_ENTITY_TYPES as readonly string[]).includes(
    entityTypeRaw,
  )
    ? entityTypeRaw
    : "";
  const fromRaw = first(params?.from) ?? "";
  const toRaw = first(params?.to) ?? "";
  const from = parseAuditDate(fromRaw) ? fromRaw : "";
  const to = parseAuditDate(toRaw) ? toRaw : "";
  const requestedPage = Math.max(
    1,
    Number.parseInt(first(params?.page) ?? "1", 10) || 1,
  );

  const { items, total, page, pageSize } = await resolvePage(requestedPage, {
    q,
    action,
    entityType,
    from,
    to,
  });

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const hasFilters = Boolean(q || action || entityType || from || to);

  return (
    <div className="mx-auto w-full max-w-6xl space-y-10">
      <AdminPageHeader
        title="Audit Log"
        description="Review the append-only trail of administrative actions and events. Events are captured automatically and cannot be edited or removed."
      />

      <div className="space-y-5">
        <AdminFilterBar
          searchPlaceholder="Search by actor name, email or entity ID…"
          searchDefaultValue={q}
          selects={[
            {
              name: "action",
              label: "Action",
              defaultValue: action,
              options: [
                { value: "", label: "All actions" },
                ...AUDIT_ACTIONS.map((value) => ({
                  value,
                  label: auditActionLabel(value),
                })),
              ],
            },
            {
              name: "entityType",
              label: "Entity",
              defaultValue: entityType,
              options: [
                { value: "", label: "All entities" },
                ...AUDIT_ENTITY_TYPES.map((value) => ({
                  value,
                  label: auditEntityLabel(value),
                })),
              ],
            },
          ]}
          dateInputs={[
            { name: "from", label: "From", defaultValue: from },
            { name: "to", label: "To", defaultValue: to },
          ]}
        />

        <p className="text-xs text-ink-faint">
          {total} {total === 1 ? "event" : "events"}
        </p>

        {items.length === 0 ? (
          <AdminEmptyState
            title={hasFilters ? "No audit events match" : "No audit events yet"}
            description={
              hasFilters
                ? "Try adjusting your search or filters."
                : "Audit events will appear here as administrative actions take place."
            }
          />
        ) : (
          <AdminCard flush className="overflow-hidden">
            <AuditLogTable items={items} />
          </AdminCard>
        )}

        {totalPages > 1 && (
          <nav
            aria-label="Audit log pagination"
            className="flex items-center justify-between border-t border-line pt-6 text-sm"
          >
            <span className="text-xs text-ink-faint">
              Page {page} of {totalPages}
            </span>
            <div className="flex gap-2">
              {page > 1 && (
                <a
                  href={`/admin/audit?${qs({ q, action, entityType, from, to, page: page - 1 })}`}
                  className="rounded-[var(--radius-blob)] border border-line bg-paper px-3 py-1.5 text-sm text-ink-soft transition-colors hover:border-navy-800 hover:text-navy-800"
                >
                  ← Previous
                </a>
              )}
              {page < totalPages && (
                <a
                  href={`/admin/audit?${qs({ q, action, entityType, from, to, page: page + 1 })}`}
                  className="rounded-[var(--radius-blob)] border border-line bg-paper px-3 py-1.5 text-sm text-ink-soft transition-colors hover:border-navy-800 hover:text-navy-800"
                >
                  Next →
                </a>
              )}
            </div>
          </nav>
        )}
      </div>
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