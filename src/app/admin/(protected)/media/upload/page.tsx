import { requirePermission } from "@/lib/auth/session";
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

  return (
    <div className="mx-auto w-full max-w-3xl space-y-8">
      <AdminBreadcrumbs
        items={[
          { label: "Media Library", href: "/admin/media" },
          { label: "Upload" },
        ]}
      />

      <AdminPageHeader
        title="Upload asset"
        description="Images (JPEG, PNG, WebP up to 5 MB) and documents (PDF up to 15 MB). Choose Private for anything intended for internal staff only."
      />

      <AdminCard>
        <MediaUploadForm />
      </AdminCard>
    </div>
  );
}