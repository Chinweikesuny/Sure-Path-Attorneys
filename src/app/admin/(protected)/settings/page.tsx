import { AdminModuleComingSoon } from "@/components/admin/admin-module-coming-soon";

export const dynamic = "force-dynamic";

export default function AdminSettingsPage() {
  return (
    <AdminModuleComingSoon
      permission="SITE_SETTINGS_VIEW"
      createPermission="SITE_SETTINGS_EDIT"
      createLabel="Edit settings"
      title="Site Settings"
      description="Manage site-wide configuration such as contact details and branding."
      eta="Phase 5C"
    />
  );
}