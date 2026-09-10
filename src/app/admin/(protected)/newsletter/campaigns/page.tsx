import { requirePermission } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/rbac";
import {
  listCampaigns,
  getCampaignSummary,
  CAMPAIGN_SORT_OPTIONS,
  CAMPAIGN_STATUS_OPTIONS,
  type CampaignSort,
} from "@/lib/admin/campaigns";
import { CampaignStatus } from "@prisma/client";
import { AdminPageHeader, AdminCard, AdminEmptyState } from "@/components/admin/ui";
import { AdminButton } from "@/components/admin/ui/admin-button";
import { AdminFilterBar } from "@/components/admin/admin-filter-bar";
import { CampaignList } from "@/components/admin/newsletter/campaign-list";

export const dynamic = "force-dynamic";

export const metadata = {
  robots: { index: false, follow: false },
};

type SearchParams = Promise<{
  q?: string | string[];
  status?: string | string[];
  sort?: string;
  page?: string | string[];
} | undefined>;

function csv(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

export default async function AdminCampaignsPage({ searchParams }: { searchParams: SearchParams }) {
  const current = await requirePermission("NEWSLETTER_VIEW");
  const canCreate = hasPermission(current.admin.role, "NEWSLETTER_MANAGE");
  const canManage = hasPermission(current.admin.role, "NEWSLETTER_MANAGE");

  const params = await searchParams;
  const q = csv(params?.q);
  const statusRaw = csv(params?.status);
  const status = CAMPAIGN_STATUS_OPTIONS.some((o) => o.value === statusRaw)
    ? (statusRaw as CampaignStatus)
    : undefined;
  const sort: CampaignSort = CAMPAIGN_SORT_OPTIONS.some((s) => s.value === params?.sort)
    ? (params!.sort as CampaignSort)
    : "date-desc";
  const page = Math.max(1, Number.parseInt(csv(params?.page) || "1", 10) || 1);

  const [result, summary] = await Promise.all([
    listCampaigns({ q, status, sort, page }),
    getCampaignSummary(),
  ]);

  const { items, total, page: currentPage, pageSize } = result;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="mx-auto w-full max-w-6xl space-y-8">
      <div className="flex items-start justify-between gap-4">
        <AdminPageHeader
          title="Newsletter campaigns"
          description={`Broadcasts to confirmed subscribers. ${summary.drafts} draft${summary.drafts === 1 ? "" : "s"}, ${summary.sent} sent, ${summary.failed} failed · ${summary.totalRecipients} recipients delivered across sent campaigns.`}
        />
        {canCreate && (
          <AdminButton href="/admin/newsletter/campaigns/new" variant="primary">
            New campaign
          </AdminButton>
        )}
      </div>

      <AdminFilterBar
        searchPlaceholder="Search by title…"
        searchDefaultValue={q}
        selects={[
          {
            name: "status",
            label: "Status",
            defaultValue: status ?? "",
            options: [
              { value: "", label: "All statuses" },
              ...CAMPAIGN_STATUS_OPTIONS.map((o) => ({ value: o.value, label: o.label })),
            ],
          },
          {
            name: "sort",
            label: "Sort",
            defaultValue: sort,
            options: CAMPAIGN_SORT_OPTIONS.map((s) => ({ value: s.value, label: s.label })),
          },
        ]}
      />

      <p className="text-xs text-ink-faint">
        {total} {total === 1 ? "campaign" : "campaigns"}
      </p>

      {items.length === 0 ? (
        <AdminEmptyState
          title={q || status ? "No campaigns match" : "No campaigns yet"}
          description={
            q || status
              ? "Try adjusting your search or filters."
              : "Create a campaign to send a newsletter to confirmed subscribers."
          }
        />
      ) : (
        <AdminCard flush className="overflow-hidden">
          <CampaignList campaigns={items} canManage={canManage} />
        </AdminCard>
      )}

      {totalPages > 1 && (
        <nav aria-label="Pagination" className="flex items-center justify-between border-t border-line pt-6 text-sm">
          <span className="text-xs text-ink-faint">
            Page {currentPage} of {totalPages}
          </span>
          <div className="flex gap-2">
            {currentPage > 1 && (
              <a
                href={`/admin/newsletter/campaigns?${qs({ q, status, sort, page: currentPage - 1 })}`}
                className="rounded-[var(--radius-blob)] border border-line bg-paper px-3 py-1.5 text-sm text-ink-soft transition-colors hover:border-navy-800 hover:text-navy-800"
              >
                ← Previous
              </a>
            )}
            {currentPage < totalPages && (
              <a
                href={`/admin/newsletter/campaigns?${qs({ q, status, sort, page: currentPage + 1 })}`}
                className="rounded-[var(--radius-blob)] border border-line bg-paper px-3 py-1.5 text-sm text-ink-soft transition-colors hover:border-navy-800 hover:text-navy-800"
              >
                Next →
              </a>
            )}
          </div>
        </nav>
      )}
    </div>
  );
}

function qs(params: Record<string, string | number | undefined>): string {
  const sp = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") sp.set(key, String(value));
  }
  return sp.toString();
}
