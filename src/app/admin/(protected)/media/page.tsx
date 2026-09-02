import { AdminModuleComingSoon } from "@/components/admin/admin-module-coming-soon";

export const dynamic = "force-dynamic";

export default function AdminMediaPage() {
  return (
    <AdminModuleComingSoon
      permission="MEDIA_VIEW"
      createPermission="MEDIA_UPLOAD"
      createLabel="Upload"
      title="Media Library"
      description="Manage uploaded images, documents and other assets used across the site."
    />
  );
}