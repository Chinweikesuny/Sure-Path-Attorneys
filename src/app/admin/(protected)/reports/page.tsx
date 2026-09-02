import { AdminModuleComingSoon } from "@/components/admin/admin-module-coming-soon";

export const dynamic = "force-dynamic";

export default function AdminReportsPage() {
  return (
    <AdminModuleComingSoon
      permission="REPORT_VIEW"
      createPermission="REPORT_CREATE"
      createLabel="Create report"
      title="Monthly Reports"
      description="Manage the firm's monthly insight reports, including publication and PDF assets."
    />
  );
}