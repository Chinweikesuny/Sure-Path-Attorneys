import { NextResponse } from "next/server";
import { assertAdmin } from "@/lib/auth/session";
import { getLegalAccess, hasLegalPermission } from "@/lib/auth/legal-access";
import { hasPermission } from "@/lib/auth/rbac";
import { analyticsVisibilityFor, getAnalyticsDashboard } from "@/lib/analytics/service";
import { ANALYTICS_RANGE_KEYS, type AnalyticsRangeKey } from "@/lib/analytics/ranges";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const actor = await assertAdmin();
  if (!actor) return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });

  const legalAccess = await getLegalAccess(actor);
  const canSeeLegalAnalytics = Boolean(legalAccess && hasLegalPermission(legalAccess, "MATTER_VIEW"));
  const canSeeWebsiteAnalytics = hasPermission(actor.admin.role, "ENQUIRY_VIEW");
  if (!canSeeLegalAnalytics && !canSeeWebsiteAnalytics) {
    return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  }

  const url = new URL(request.url);
  const raw = url.searchParams.get("range") ?? "30d";
  const range: AnalyticsRangeKey = (ANALYTICS_RANGE_KEYS as readonly string[]).includes(raw)
    ? (raw as AnalyticsRangeKey)
    : "30d";

  const visibility = analyticsVisibilityFor(actor.admin.role, canSeeLegalAnalytics);
  const data = await getAnalyticsDashboard(
    range,
    visibility,
    Date.now(),
    canSeeLegalAnalytics ? legalAccess : null,
  );

  return NextResponse.json(data);
}