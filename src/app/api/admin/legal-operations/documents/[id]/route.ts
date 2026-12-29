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
  const document = await db.documents.findUnique({
    where: { id },
    select: {
      id: true,
      matterId: true,
      media: { select: { id: true, objectKey: true, originalFilename: true, visibility: true } },
    },
  });
  if (!document) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  if (!document.matterId || document.media.visibility !== "PRIVATE" || !document.media.objectKey) {
    return NextResponse.json({ error: "DOCUMENT_UNAVAILABLE" }, { status: 503 });
  }
  const scopedActor = await assertLegalPermission("DOCUMENT_VIEW", { matterId: document.matterId });
  if (!scopedActor) return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  try {
    const url = await signedObjectUrl(document.media.objectKey, { expiresIn: 60, filename: document.media.originalFilename ?? undefined });
    const { ipAddress, userAgent } = describeRequest(request.headers);
    await logAudit({ actorId: actor.admin.id, action: "MATTER_DOCUMENT_DOWNLOADED", entityType: "Document", entityId: document.id, ipAddress, userAgent, metadata: { matterId: document.matterId, mediaId: document.media.id } });
    return NextResponse.redirect(new URL(url, request.url));
  } catch (error) {
    console.error("[legal-ops] secure document retrieval failed", error);
    return NextResponse.json({ error: "DOCUMENT_UNAVAILABLE" }, { status: 503 });
  }
}
