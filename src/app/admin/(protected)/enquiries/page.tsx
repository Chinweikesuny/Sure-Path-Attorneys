import { requirePermission } from "@/lib/auth/session";
import {
  listEnquiries,
  countOpenEnquiries,
  ENQUIRY_SORT_OPTIONS,
  type EnquirySort,
} from "@/lib/admin/enquiries";
import { ENQUIRY_STATUS_OPTIONS } from "@/lib/admin/enquiry-form";
import {
  AdminPageHeader,
  AdminCard,
  AdminEmptyState,
} from "@/components/admin/ui";
import { EnquiriesTable } from "@/components/admin/enquiries/enquiries-table";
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

export default async function AdminEnquiriesPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  await requirePermission("ENQUIRY_VIEW");

  const params = await searchParams;
  const q = csv(params?.q);
  const statusRaw = csv(params?.status);
  const status = ENQUIRY_STATUS_OPTIONS.some((o) => o.value === statusRaw)
    ? (statusRaw as (typeof ENQUIRY_STATUS_OPTIONS)[number]["value"])
    : undefined;
  const sort: EnquirySort = ENQUIRY_SORT_OPTIONS.some((s) => s.value === params?.sort)
    ? (params!.sort as EnquirySort)
    : "date-desc";
  const page = Math.max(1, Number.parseInt(csv(params?.page) || "1", 10) || 1);

  const [result, openCount] = await Promise.all([
    listEnquiries({ q, status, sort, page }),
    countOpenEnquiries(),
  ]);

  const { items, total, page: currentPage, pageSize } = result;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="mx-auto w-full max-w-6xl space-y-8">
      <AdminPageHeader
        title="Enquiries"
        description={`Website contact submissions. ${openCount} open (new or in review).`}
      />

      <AdminFilterBar
        searchPlaceholder="Search by name, email or subject…"
        searchDefaultValue={q}
        selects={[
          {
            name: "status",
            label: "Status",
            defaultValue: status ?? "",
            options: [
              { value: "", label: "All statuses" },
              ...ENQUIRY_STATUS_OPTIONS.map((o) => ({ value: o.value, label: o.label })),
            ],
          },
          {
            name: "sort",
            label: "Sort",
            defaultValue: sort,
            options: ENQUIRY_SORT_OPTIONS.map((s) => ({ value: s.value, label: s.label })),
          },
        ]}
      />

      <p className="text-xs text-ink-faint">
        {total} {total === 1 ? "enquiry" : "enquiries"}
      </p>

      {items.length === 0 ? (
        <AdminEmptyState
          title={q || status ? "No enquiries match" : "No enquiries yet"}
          description={
            q || status
              ? "Try adjusting your search or filters."
              : "Enquiries submitted through the website contact form will appear here."
          }
        />
      ) : (
        <AdminCard flush className="overflow-hidden">
          <EnquiriesTable enquiries={items} />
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
                href={`/admin/enquiries?${qs({ q, status, sort, page: currentPage - 1 })}`}
                className="rounded-[var(--radius-blob)] border border-line bg-paper px-3 py-1.5 text-sm text-ink-soft transition-colors hover:border-navy-800 hover:text-navy-800"
              >
                ← Previous
              </a>
            )}
            {currentPage < totalPages && (
              <a
                href={`/admin/enquiries?${qs({ q, status, sort, page: currentPage + 1 })}`}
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