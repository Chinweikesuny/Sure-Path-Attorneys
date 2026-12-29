import { NextResponse } from "next/server";
import { MediaKind } from "@prisma/client";
import { assertPermission } from "@/lib/auth/session";
import { assertLegalPermission } from "@/lib/auth/legal-access";
import { describeRequest, logAudit } from "@/lib/auth/audit";
import { db } from "@/lib/db";
import { storageConfigError } from "@/lib/storage/config";
import { publicObjectUrl, signedObjectUrl } from "@/lib/storage";

export const runtime = "nodejs";

/**
 * GET /api/admin/media/[id]/signed
 *
 * Authorized generation of a short-lived signed URL for a PRIVATE media object.
 * This endpoint NEVER signs an arbitrary requester-supplied key: it authenticates
 * the administrator, resolves the media record by its DB id, checks the access
 * policy (CVs additionally require CAREER_VIEW as they are recruitment material)
 * and only then generates a URL scoped to that object. Public media is returned
 * as its plain public URL.
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const matterDocument = await db.documents.findFirst({
    where: { mediaId: id, matterId: { not: null } },
    select: { matterId: true },
  });
  const actor = matterDocument?.matterId
    ? await assertLegalPermission("DOCUMENT_VIEW", { matterId: matterDocument.matterId })
    : await assertPermission("MEDIA_VIEW");
  if (!actor) {
    return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  }

  const configError = storageConfigError();
  if (configError) {
    console.error("[storage] provider misconfiguration", configError);
    return NextResponse.json({ error: "STORAGE_NOT_CONFIGURED" }, { status: 503 });
  }

  const media = await db.media.findUnique({
    where: { id },
    select: { id: true, kind: true, visibility: true, objectKey: true, url: true, originalFilename: true },
  });
  if (!media) {
    return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  }

  if (matterDocument && media.visibility !== "PRIVATE") {
    return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  }

  if (media.kind === MediaKind.CV) {
    const canReview = await assertPermission("CAREER_VIEW");
    if (!canReview) {
      return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
    }
  }

  if (!media.objectKey) {
    // Legacy rows only carry a URL reference; there is no object to sign.
    return NextResponse.json({ url: media.url, public: true }, { status: 200 });
  }

  const filename = media.originalFilename || undefined;

  if (media.visibility === "PUBLIC") {
    return NextResponse.json(
      { url: publicObjectUrl(media.objectKey) ?? media.url, public: true },
      { status: 200 },
    );
  }

  const url = await signedObjectUrl(media.objectKey, {
    expiresIn: 300,
    filename,
  });

  const { ipAddress, userAgent } = describeRequest(request.headers);
  await logAudit({
    actorId: actor.admin.id,
    action: "MEDIA_SIGNED_URL_GENERATED",
    entityType: "Media",
    entityId: media.id,
    ipAddress,
    userAgent,
    metadata: { kind: media.kind },
  });

  return NextResponse.json({ url, public: false }, { status: 200 });
}