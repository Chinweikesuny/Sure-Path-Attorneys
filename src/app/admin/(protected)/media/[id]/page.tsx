import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/rbac";
import { MediaVisibility } from "@prisma/client";
import { getMediaAdmin } from "@/lib/admin/media";
import { MEDIA_KIND_LABELS, VISIBILITY_LABELS } from "@/lib/admin/media-form";
import { isStorageConfigured, storageConfigError } from "@/lib/storage/config";
import {
  AdminPageHeader,
  AdminBreadcrumbs,
  AdminCard,
  AdminBadge,
  AdminButton,
} from "@/components/admin/ui";
import { MediaEditForm } from "@/components/admin/media/media-edit-form";
import { MediaDeleteButton } from "@/components/admin/media/media-delete-button";
import { MediaPreview } from "@/components/admin/media/media-preview";

export const dynamic = "force-dynamic";

export const metadata = {
  robots: { index: false, follow: false },
};

type Context = { params: Promise<{ id: string }> };

function formatBytes(bytes: number | null): string {
  if (bytes === null) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(date: Date): string {
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export default async function AdminMediaDetailPage({ params }: Context) {
  const current = await requirePermission("MEDIA_VIEW");
  const role = current.admin.role;
  const canEdit = hasPermission(role, "MEDIA_EDIT");
  const canDelete = hasPermission(role, "MEDIA_DELETE");

  const { id } = await params;
  const media = await getMediaAdmin(id);
  if (!media) notFound();

  const storageMode = isStorageConfigured() ? "Object storage" : "Local mock storage";
  const storageProblem = storageConfigError();

  return (
    <div className="mx-auto w-full max-w-4xl space-y-8">
      <AdminBreadcrumbs
        items={[
          { label: "Media Library", href: "/admin/media" },
          { label: media.title || media.originalFilename || media.id },
        ]}
      />

      {storageProblem && (
        <AdminCard title="Storage configuration error">
          <p className="text-sm text-red-800">
            Object storage is not configured correctly. Uploads and storage access are disabled:
            <code className="mt-1 block whitespace-pre-wrap break-all text-xs">{storageProblem}</code>
          </p>
        </AdminCard>
      )}

      <AdminPageHeader
        title={media.title || media.originalFilename || "Untitled asset"}
        description={`${MEDIA_KIND_LABELS[media.kind] ?? media.kind} · ${
          VISIBILITY_LABELS[media.visibility]
        }`}
        action={
          <div className="flex items-center gap-2">
            <AdminButton href="/admin/media" variant="secondary" size="sm">
              Back
            </AdminButton>
            {canDelete && <MediaDeleteButton id={media.id} />}
          </div>
        }
      />

      {/* Preview */}
      {media.objectKey ? (
        <AdminCard title="Preview" description={`Served from ${storageMode}`}>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
            <MediaPreview
              id={media.id}
              kind={media.kind}
              visibility={media.visibility}
              url={media.url}
              originalFilename={media.originalFilename}
              alt={media.alt}
            />
            <dl className="space-y-2 text-sm">
              <div className="flex gap-3">
                <dt className="w-24 shrink-0 text-xs uppercase tracking-[var(--tracking-overline)] text-ink-faint">File</dt>
                <dd className="text-ink">{media.originalFilename || "—"}</dd>
              </div>
              <div className="flex gap-3">
                <dt className="w-24 shrink-0 text-xs uppercase tracking-[var(--tracking-overline)] text-ink-faint">Type</dt>
                <dd className="text-ink">{media.mimeType || "—"}</dd>
              </div>
              <div className="flex gap-3">
                <dt className="w-24 shrink-0 text-xs uppercase tracking-[var(--tracking-overline)] text-ink-faint">Size</dt>
                <dd className="text-ink">{formatBytes(media.sizeBytes)}</dd>
              </div>
              {media.width && media.height && (
                <div className="flex gap-3">
                  <dt className="w-24 shrink-0 text-xs uppercase tracking-[var(--tracking-overline)] text-ink-faint">Dimensions</dt>
                  <dd className="text-ink">{media.width} × {media.height}px</dd>
                </div>
              )}
              <div className="flex gap-3">
                <dt className="w-24 shrink-0 text-xs uppercase tracking-[var(--tracking-overline)] text-ink-faint">Object key</dt>
                <dd className="break-all font-mono text-xs text-ink-soft">{media.objectKey}</dd>
              </div>
              <div className="flex gap-3">
                <dt className="w-24 shrink-0 text-xs uppercase tracking-[var(--tracking-overline)] text-ink-faint">Uploaded</dt>
                <dd className="text-ink">{formatDate(media.createdAt)}</dd>
              </div>
              <div className="flex gap-3">
                <dt className="w-24 shrink-0 text-xs uppercase tracking-[var(--tracking-overline)] text-ink-faint">By</dt>
                <dd className="text-ink">{media.uploadedBy?.name ?? "—"}</dd>
              </div>
            </dl>
          </div>
        </AdminCard>
      ) : (
        <AdminCard title="Asset">
          <p className="text-sm text-ink-soft">
            This record is a legacy URL reference: <code className="break-all text-xs">{media.url}</code>
          </p>
        </AdminCard>
      )}

      {/* Metadata editor */}
      {canEdit ? (
        <AdminCard title="Metadata">
          <MediaEditForm
            id={media.id}
            kind={media.kind}
            visibility={media.visibility}
            title={media.title}
            alt={media.alt}
            description={media.description}
          />
        </AdminCard>
      ) : (
        <AdminCard title="Metadata">
          <dl className="grid gap-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs uppercase tracking-[var(--tracking-overline)] text-ink-faint">Title</dt>
              <dd className="mt-1 text-ink">{media.title || "—"}</dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-[var(--tracking-overline)] text-ink-faint">Access</dt>
              <dd className="mt-1">
                <AdminBadge tone={media.visibility === MediaVisibility.PUBLIC ? "success" : "warning"}>
                  {VISIBILITY_LABELS[media.visibility]}
                </AdminBadge>
              </dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-[var(--tracking-overline)] text-ink-faint">Alt text</dt>
              <dd className="mt-1 text-ink">{media.alt || "—"}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-xs uppercase tracking-[var(--tracking-overline)] text-ink-faint">Description</dt>
              <dd className="mt-1 text-ink">{media.description || "—"}</dd>
            </div>
          </dl>
        </AdminCard>
      )}
    </div>
  );
}