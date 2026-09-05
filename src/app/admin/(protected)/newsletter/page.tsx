import { requirePermission } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/rbac";
import {
  getNewsletterSummary,
  listNewsletterSubscribers,
  NEWSLETTER_SORT_OPTIONS,
  NEWSLETTER_STATUS_OPTIONS,
  type NewsletterSort,
} from "@/lib/admin/newsletter";
import { SubscriberStatus } from "@prisma/client";
import {
  AdminPageHeader,
  AdminCard,
  AdminEmptyState,
} from "@/components/admin/ui";
import { NewsletterTable } from "@/components/admin/newsletter/newsletter-table";
import { AdminFilterBar } from "@/components/admin/admin-filter-bar";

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

export default async function AdminNewsletterPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const current = await requirePermission("NEWSLETTER_VIEW");
  const canManage = hasPermission(current.admin.role, "NEWSLETTER_MANAGE");

  const params = await searchParams;
  const q = csv(params?.q);
  const statusRaw = csv(params?.status);
  const status = NEWSLETTER_STATUS_OPTIONS.some((o) => o.value === statusRaw)
    ? (statusRaw as SubscriberStatus)
    : undefined;
  const sort: NewsletterSort = NEWSLETTER_SORT_OPTIONS.some((s) => s.value === params?.sort)
    ? (params!.sort as NewsletterSort)
    : "date-desc";
  const page = Math.max(1, Number.parseInt(csv(params?.page) || "1", 10) || 1);

  const [result, summary] = await Promise.all([
    listNewsletterSubscribers({ q, status, sort, page }),
    getNewsletterSummary(),
  ]);

  const { items, total, page: currentPage, pageSize } = result;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="mx-auto w-full max-w-6xl space-y-8">
      <AdminPageHeader
        title="Newsletter"
        description={`Newsletter subscribers (double opt-in). ${summary.subscribed} subscribed, ${summary.pending} pending confirmation, ${summary.unsubscribed} unsubscribed.`}
      />

      <AdminFilterBar
        searchPlaceholder="Search by email…"
        searchDefaultValue={q}
        selects={[
          {
            name: "status",
            label: "Status",
            defaultValue: status ?? "",
            options: [
              { value: "", label: "All statuses" },
              ...NEWSLETTER_STATUS_OPTIONS.map((o) => ({ value: o.value, label: o.label })),
            ],
          },
          {
            name: "sort",
            label: "Sort",
            defaultValue: sort,
            options: NEWSLETTER_SORT_OPTIONS.map((s) => ({ value: s.value, label: s.label })),
          },
        ]}
      />

      <p className="text-xs text-ink-faint">
        {total} {total === 1 ? "subscriber" : "subscribers"}
      </p>

      {items.length === 0 ? (
        <AdminEmptyState
          title={q || status ? "No subscribers match" : "No subscribers yet"}
          description={
            q || status
              ? "Try adjusting your search or filters."
              : "Subscriptions captured through the newsletter form in the public footer will appear here once confirmation is requested."
          }
        />
      ) : (
        <AdminCard flush className="overflow-hidden">
          <NewsletterTable subscribers={items} canManage={canManage} />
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
                href={`/admin/newsletter?${qs({ q, status, sort, page: currentPage - 1 })}`}
                className="rounded-[var(--radius-blob)] border border-line bg-paper px-3 py-1.5 text-sm text-ink-soft transition-colors hover:border-navy-800 hover:text-navy-800"
              >
                ← Previous
              </a>
            )}
            {currentPage < totalPages && (
              <a
                href={`/admin/newsletter?${qs({ q, status, sort, page: currentPage + 1 })}`}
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