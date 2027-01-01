import { requirePermission } from "@/lib/auth/session";
import { getStorageConfig } from "@/lib/storage/config";
import {
  AdminPageHeader,
  AdminBreadcrumbs,
  AdminCard,
} from "@/components/admin/ui";
import { MediaUploadForm } from "@/components/admin/media/media-upload-form";

export const dynamic = "force-dynamic";

export const metadata = {
  robots: { index: false, follow: false },
};

export default async function AdminMediaUploadPage() {
  await requirePermission("MEDIA_UPLOAD");
  const storage = getStorageConfig();
  const uploadAvailable = storage.provider === "s3" || storage.provider === "local";

  return (
    <div className="mx-auto w-full max-w-3xl space-y-8">
      <AdminBreadcrumbs
        items={[
          { label: "Media Library", href: "/admin/media" },
          { label: "Add media" },
        ]}
      />

      <AdminPageHeader
        title="Add media"
        description="Upload a file when object storage is configured, or add a direct file URL now. Private assets remain restricted to signed/admin access."
      />

      <AdminCard>
        <MediaUploadForm uploadAvailable={uploadAvailable} />
      </AdminCard>
    </div>
  );
}