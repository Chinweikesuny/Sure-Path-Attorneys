import { AdminModuleComingSoon } from "@/components/admin/admin-module-coming-soon";

export const dynamic = "force-dynamic";

export default function AdminInsightsPage() {
  return (
    <AdminModuleComingSoon
      permission="INSIGHT_VIEW"
      createPermission="INSIGHT_CREATE"
      createLabel="Create insight"
      title="Insights"
      description="Draft, edit and publish legal commentary and analysis, with categories and tags."
    />
  );
}