import { NextResponse } from "next/server";
import { assertPermission } from "@/lib/auth/session";
import { analyticsVisibilityFor, getAnalyticsDashboard } from "@/lib/analytics/service";
import { ANALYTICS_RANGE_KEYS, type AnalyticsRangeKey } from "@/lib/analytics/ranges";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const actor = await assertPermission("ENQUIRY_VIEW");
  if (!actor) return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });

  const url = new URL(request.url);
  const raw = url.searchParams.get("range") ?? "30d";
  const range: AnalyticsRangeKey = (ANALYTICS_RANGE_KEYS as readonly string[]).includes(raw)
    ? (raw as AnalyticsRangeKey)
    : "30d";

  const visibility = analyticsVisibilityFor(actor.admin.role);
  const data = await getAnalyticsDashboard(range, visibility);

  return NextResponse.json(data);
}