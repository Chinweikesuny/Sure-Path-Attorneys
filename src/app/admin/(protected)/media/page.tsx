import { requirePermission } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/rbac";
import { MediaKind, MediaVisibility } from "@prisma/client";
import {
  listMedia,
  allMediaKinds,
  type MediaSort,
} from "@/lib/admin/media";
import { MEDIA_KIND_LABELS, VISIBILITY_LABELS } from "@/lib/admin/media-form";
import {
  AdminPageHeader,
  AdminButton,
  AdminCard,
  AdminEmptyState,
} from "@/components/admin/ui";
import { MediaTable } from "@/components/admin/media/media-table";
import { AdminFilterBar } from "@/components/admin/admin-filter-bar";

export const dynamic = "force-dynamic";

export const metadata = {
  robots: { index: false, follow: false },
};

const SORTS: { value: MediaSort; label: string }[] = [
  { value: "updated-desc", label: "Recently updated" },
  { value: "updated-asc", label: "Least recently updated" },
  { value: "created-desc", label: "Recently created" },
  { value: "title-asc", label: "Title (A–Z)" },
  { value: "size-desc", label: "Largest file" },
];

type SearchParams = Promise<{
  q?: string | string[];
  kind?: string | string[];
  visibility?: string | string[];
  sort?: string;
  page?: string | string[];
} | undefined>;

function csv(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

export default async function AdminMediaLibraryPage({ searchParams }: { searchParams: SearchParams }) {
  const current = await requirePermission("MEDIA_VIEW");
  const role = current.admin.role;
  const canUpload = hasPermission(role, "MEDIA_UPLOAD");
  const canEdit = hasPermission(role, "MEDIA_EDIT");
  const canDelete = hasPermission(role, "MEDIA_DELETE");

  const params = await searchParams;
  const q = csv(params?.q);
  const kindRaw = csv(params?.kind);
  const kind: MediaKind | undefined = Object.values(MediaKind).includes(kindRaw as MediaKind)
    ? (kindRaw as MediaKind)
    : undefined;
  const visibilityRaw = csv(params?.visibility);
  const visibility: MediaVisibility | undefined =
    visibilityRaw === MediaVisibility.PRIVATE || visibilityRaw === MediaVisibility.PUBLIC
      ? (visibilityRaw as MediaVisibility)
      : undefined;
  const sort: MediaSort = SORTS.some((s) => s.value === params?.sort)
    ? (params!.sort as MediaSort)
    : "updated-desc";
  const page = Math.max(
    1,
    Number.parseInt(csv(params?.page) || "1", 10) || 1,
  );

  const { items, total, page: currentPage, pageSize } = await listMedia({
    q,
    kind,
    visibility,
    sort,
    page,
  });
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="mx-auto w-full max-w-6xl space-y-8">
      <AdminPageHeader
        title="Media Library"
        description="Images, documents and CVs stored in object storage. Private assets are only ever served through short-lived signed URLs."
        action={
          canUpload ? (
            <AdminButton href="/admin/media/upload" size="sm">
              <span aria-hidden="true">+</span> Upload
            </AdminButton>
          ) : undefined
        }
      />

      <AdminFilterBar
        searchPlaceholder="Search by title, file name or description…"
        searchDefaultValue={q}
        selects={[
          {
            name: "kind",
            label: "Category",
            defaultValue: kind ?? "",
            options: [
              { value: "", label: "All categories" },
              ...allMediaKinds().map((k) => ({
                value: k,
                label: MEDIA_KIND_LABELS[k],
              })),
            ],
          },
          {
            name: "visibility",
            label: "Access",
            defaultValue: visibility ?? "",
            options: [
              { value: "", label: "All access" },
              { value: MediaVisibility.PUBLIC, label: VISIBILITY_LABELS[MediaVisibility.PUBLIC] },
              { value: MediaVisibility.PRIVATE, label: VISIBILITY_LABELS[MediaVisibility.PRIVATE] },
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
        {total} {total === 1 ? "asset" : "assets"}
        {kind ? ` in ${MEDIA_KIND_LABELS[kind].toLowerCase()}` : ""}
      </p>

      {items.length === 0 ? (
        <AdminEmptyState
          title={q || kind || visibility ? "No assets match" : "No media yet"}
          description={
            q || kind || visibility
              ? "Try adjusting your search or filters."
              : "Upload your first image or document to build the media library."
          }
          action={
            canUpload ? <AdminButton href="/admin/media/upload">Upload an asset</AdminButton> : undefined
          }
        />
      ) : (
        <AdminCard flush className="overflow-hidden">
          <MediaTable items={items} canEdit={canEdit} canDelete={canDelete} />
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
                href={`/admin/media?${qs({ q, kind, visibility, sort, page: currentPage - 1 })}`}
                className="rounded-[var(--radius-blob)] border border-line bg-paper px-3 py-1.5 text-sm text-ink-soft transition-colors hover:border-navy-800 hover:text-navy-800"
              >
                ← Previous
              </a>
            )}
            {currentPage < totalPages && (
              <a
                href={`/admin/media?${qs({ q, kind, visibility, sort, page: currentPage + 1 })}`}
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