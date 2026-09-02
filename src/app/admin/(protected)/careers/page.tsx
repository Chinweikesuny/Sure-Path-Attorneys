import { AdminModuleComingSoon } from "@/components/admin/admin-module-coming-soon";

export const dynamic = "force-dynamic";

export default function AdminCareersPage() {
  return (
    <AdminModuleComingSoon
      permission="CAREER_VIEW"
      createPermission="CAREER_CREATE"
      createLabel="Add vacancy"
      title="Careers"
      description="Manage vacancies and review submitted applications."
    />
  );
}