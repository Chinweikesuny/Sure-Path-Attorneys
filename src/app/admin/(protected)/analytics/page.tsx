import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth/session";
import { getLegalAccess, hasLegalPermission } from "@/lib/auth/legal-access";
import { hasPermission } from "@/lib/auth/rbac";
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
  const current = await requireAdmin();
  const legalAccess = await getLegalAccess(current);
  const canSeeLegalAnalytics = Boolean(legalAccess && hasLegalPermission(legalAccess, "MATTER_VIEW"));
  const canSeeWebsiteAnalytics = hasPermission(current.admin.role, "ENQUIRY_VIEW");
  if (!canSeeLegalAnalytics && !canSeeWebsiteAnalytics) redirect("/admin/unauthorized");

  const visibility = analyticsVisibilityFor(current.admin.role, canSeeLegalAnalytics);
  const initialData = await getAnalyticsDashboard(
    "30d",
    visibility,
    undefined,
    canSeeLegalAnalytics ? legalAccess : null,
  );

  const params = await searchParams;
  const activityId = first(params?.activity)?.trim() ?? null;

  return <Dashboard initialData={initialData} initialActivityId={activityId} />;
}