import { requirePermission } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/rbac";
import { getAdminSettings } from "@/lib/admin/settings";
import { toFormValues } from "@/lib/admin/settings-form";
import { AdminPageHeader } from "@/components/admin/ui/admin-page-header";
import { AdminCard } from "@/components/admin/ui/admin-card";
import { SettingsEditor } from "@/components/admin/settings/settings-editor";

export const dynamic = "force-dynamic";

export const metadata = {
  robots: { index: false, follow: false },
};

export default async function AdminSettingsPage() {
  const current = await requirePermission("SITE_SETTINGS_VIEW");
  const canEdit = hasPermission(current.admin.role, "SITE_SETTINGS_EDIT");
  const settings = await getAdminSettings();

  return (
    <div className="mx-auto w-full max-w-4xl space-y-8">
      <AdminPageHeader
        title="Site Settings"
        description="Manage site-wide content shown across the public site — branding, contact details, social profiles and the legal disclaimer."
      />
      <AdminCard className="p-5 sm:p-8">
        <SettingsEditor
          initial={toFormValues(settings)}
          canEdit={canEdit}
          url={settings.url}
          locale={settings.locale}
        />
      </AdminCard>
    </div>
  );
}