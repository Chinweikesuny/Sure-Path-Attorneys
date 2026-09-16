import { NextResponse } from "next/server";
import { assertPermission } from "@/lib/auth/session";
import { getActivityDetail, listActivityFeed } from "@/lib/analytics/activity";
import { ACTIVITY_CATEGORIES, type ActivityCategory } from "@/lib/analytics/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function parseDateParam(value: string | null): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * Live Activity API — one authoritative source (AuditLog).
 *
 * `GET ?id=<auditId>`   → full activity detail (deep-link target).
 * `GET ?category=&actor=&action=&days=&from=&to=` → filtered feed.
 *
 * The whole endpoint requires AUDIT_VIEW: audit records are sensitive
 * administrative data; the analytics charts remain ENQUIRY_VIEW-gated.
 */
export async function GET(request: Request) {
  const actor = await assertPermission("AUDIT_VIEW");
  if (!actor) return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });

  const url = new URL(request.url);
  const maybeId = url.searchParams.get("id")?.trim();

  if (maybeId) {
    const detail = await getActivityDetail(maybeId);
    if (!detail) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
    return NextResponse.json(detail);
  }

  const categoryRaw = url.searchParams.get("category") ?? "";
  const category: ActivityCategory | "" = ACTIVITY_CATEGORIES.some((c) => c.value === categoryRaw)
    ? (categoryRaw as ActivityCategory)
    : "";

  const daysRaw = Number.parseInt(url.searchParams.get("days") ?? "0", 10);
  const fromDate = parseDateParam(url.searchParams.get("from"));
  const toDate = parseDateParam(url.searchParams.get("to"));
  const daysFrom = Number.isFinite(daysRaw) && daysRaw > 0
    ? new Date(Date.now() - daysRaw * 86_400_000)
    : null;

  const { items, generatedAt } = await listActivityFeed({
    category,
    actorId: url.searchParams.get("actor") ?? "",
    action: url.searchParams.get("action") ?? "",
    from: fromDate ?? daysFrom,
    to: toDate,
  });

  return NextResponse.json({ items, generatedAt });
}