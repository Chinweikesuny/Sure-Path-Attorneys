import { AdminModuleComingSoon } from "@/components/admin/admin-module-coming-soon";

export const dynamic = "force-dynamic";

export default function AdminPracticeAreasPage() {
  return (
    <AdminModuleComingSoon
      permission="PRACTICE_VIEW"
      createPermission="PRACTICE_CREATE"
      createLabel="Add practice area"
      title="Practice Areas"
      description="Manage the firm's practice area profiles, services and public ordering."
    />
  );
}