import { NextResponse } from "next/server";
import { assertLegalPermission } from "@/lib/auth/legal-access";
import { describeRequest, logAudit } from "@/lib/auth/audit";
import { db } from "@/lib/db";
import { signedObjectUrl } from "@/lib/storage";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };
export async function GET(request: Request, { params }: Context) {
  const actor = await assertLegalPermission("DOCUMENT_VIEW");
  if (!actor) return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  const { id } = await params;
  const document = await db.matterDocument.findUnique({ where: { id }, select: { id: true, matterId: true, storageKey: true, originalFilename: true } });
  if (!document) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  const scopedActor = await assertLegalPermission("DOCUMENT_VIEW", { matterId: document.matterId });
  if (!scopedActor) return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  try {
    const url = await signedObjectUrl(document.storageKey, { expiresIn: 60, filename: document.originalFilename });
    const { ipAddress, userAgent } = describeRequest(request.headers);
    await logAudit({ actorId: actor.admin.id, action: "MATTER_DOCUMENT_DOWNLOADED", entityType: "MatterDocument", entityId: document.id, ipAddress, userAgent });
    return NextResponse.redirect(new URL(url, request.url));
  } catch (error) {
    console.error("[legal-ops] secure document retrieval failed", error);
    return NextResponse.json({ error: "DOCUMENT_UNAVAILABLE" }, { status: 503 });
  }
}
