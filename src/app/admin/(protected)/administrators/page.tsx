import { AdminModuleComingSoon } from "@/components/admin/admin-module-coming-soon";

export const dynamic = "force-dynamic";

export default function AdminAdministratorsPage() {
  return (
    <AdminModuleComingSoon
      permission="ADMIN_VIEW"
      createPermission="ADMIN_INVITE"
      createLabel="Invite administrator"
      title="Administrators"
      description="Manage the administrator directory, roles, status and invitations."
      eta="Phase 5C"
    />
  );
}