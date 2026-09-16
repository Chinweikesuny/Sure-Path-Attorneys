import { requirePermission } from "@/lib/auth/session";
import { analyticsVisibilityFor, getAnalyticsDashboard } from "@/lib/analytics/service";
import { Dashboard } from "@/components/admin/analytics/dashboard";

export const dynamic = "force-dynamic";

export const metadata = {
  robots: { index: false, follow: false },
};

type AnalyticsSearchParams = Promise<
  { activity?: string | string[] } | undefined
>;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function AdminAnalyticsPage({
  searchParams,
}: {
  searchParams: AnalyticsSearchParams;
}) {
  const current = await requirePermission("ENQUIRY_VIEW");
  const visibility = analyticsVisibilityFor(current.admin.role);
  const initialData = await getAnalyticsDashboard("30d", visibility);

  const params = await searchParams;
  const activityId = first(params?.activity)?.trim() ?? null;

  return <Dashboard initialData={initialData} initialActivityId={activityId} />;
}