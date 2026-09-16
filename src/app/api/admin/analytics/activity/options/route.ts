import { NextResponse } from "next/server";
import { assertPermission } from "@/lib/auth/session";
import { ACTIVITY_ACTION_OPTIONS, listActivityActors } from "@/lib/analytics/activity";
import { auditActionLabel } from "@/lib/admin/format";
import { ACTIVITY_CATEGORIES } from "@/lib/analytics/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Filter vocabulary for the Live Activity controls (authenticated AUDIT_VIEW). */
export async function GET() {
  const actor = await assertPermission("AUDIT_VIEW");
  if (!actor) return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });

  const actors = await listActivityActors();
  return NextResponse.json({
    actors,
    actions: ACTIVITY_ACTION_OPTIONS.map((value) => ({ value, label: auditActionLabel(value) })),
    categories: ACTIVITY_CATEGORIES,
  });
}