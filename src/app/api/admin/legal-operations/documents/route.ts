import { NextResponse } from "next/server";
import { DocumentKind, MediaKind, MediaVisibility, VisibilityScope } from "@prisma/client";
import { assertLegalPermission } from "@/lib/auth/legal-access";
import { describeRequest, logAudit } from "@/lib/auth/audit";
import { db } from "@/lib/db";
import { storageConfigError } from "@/lib/storage/config";
import { uploadObject, deleteObject } from "@/lib/storage";
import { assertValidObjectKey, buildObjectKey } from "@/lib/storage/keys";
import { UPLOAD_POLICY, validateUpload } from "@/lib/storage/validate";
import { sniffObject } from "@/lib/storage/sniff";

export const runtime = "nodejs";
export const maxDuration = 60;

function text(form: FormData, key: string) {
  const item = form.get(key);
  return typeof item === "string" ? item.trim() : "";
}

export async function POST(request: Request) {
  const actor = await assertLegalPermission("DOCUMENT_MANAGE");
  if (!actor) return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  const configError = storageConfigError();
  if (configError) return NextResponse.json({ error: "STORAGE_NOT_CONFIGURED" }, { status: 503 });

  let form: FormData;
  try { form = await request.formData(); } catch { return NextResponse.json({ error: "INVALID_BODY" }, { status: 400 }); }
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return NextResponse.json({ error: "MISSING_FILE" }, { status: 400 });
  if (file.size > UPLOAD_POLICY.maxDocumentBytes) return NextResponse.json({ error: "SIZE_EXCEEDED_MAX_15MB" }, { status: 400 });

  const matterId = text(form, "matterId");
  const title = text(form, "title") || file.name;
  const description = text(form, "description");
  const rawType = text(form, "documentType");
  const kind = Object.values(DocumentKind).includes(rawType as DocumentKind) ? rawType as DocumentKind : DocumentKind.OTHER;
  if (!matterId || title.length > 300 || description.length > 2000) return NextResponse.json({ error: "INVALID_METADATA" }, { status: 400 });
  const matter = await db.matter.findUnique({ where: { id: matterId }, select: { id: true } });
  if (!matter) return NextResponse.json({ error: "MATTER_NOT_FOUND" }, { status: 404 });
  const scopedActor = await assertLegalPermission("DOCUMENT_MANAGE", { matterId });
  if (!scopedActor) return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });

  const bytes = new Uint8Array(await file.arrayBuffer());
  const sniffed = sniffObject(bytes);
  if (!sniffed.mimeType) return NextResponse.json({ error: "UNSUPPORTED_FILE" }, { status: 400 });
  const validation = validateUpload({ kind: "GENERAL_DOCUMENT", originalFilename: file.name, mimeType: sniffed.mimeType, sizeBytes: file.size, policy: UPLOAD_POLICY });
  if (!validation.valid) return NextResponse.json({ error: validation.error }, { status: 400 });

  const key = buildObjectKey({ kind: MediaKind.GENERAL_DOCUMENT, originalFilename: file.name });
  try { assertValidObjectKey(key); } catch { return NextResponse.json({ error: "INVALID_KEY" }, { status: 400 }); }

  try { await uploadObject({ key, body: bytes, contentType: validation.mimeType }); }
  catch (error) {
    console.error("[legal-ops] document object upload failed", error);
    return NextResponse.json({ error: "STORAGE_UPLOAD_FAILED" }, { status: 500 });
  }

  let document: { id: string; title: string; mediaId: string };
  try {
    document = await db.$transaction(async (tx) => {
      const media = await tx.media.create({
        data: {
          kind: MediaKind.GENERAL_DOCUMENT,
          visibility: MediaVisibility.PRIVATE,
          title,
          description: description || null,
          url: key,
          objectKey: key,
          originalFilename: file.name.slice(0, 255),
          mimeType: validation.mimeType,
          sizeBytes: BigInt(file.size),
          uploadedById: actor.admin.id,
        },
        select: { id: true },
      });
      return tx.documents.create({
        data: {
          matterId,
          mediaId: media.id,
          kind,
          title,
          description: description || null,
          visibility: VisibilityScope.PRIVATE,
          uploadedById: actor.admin.id,
        },
        select: { id: true, title: true, mediaId: true },
      });
    });
  } catch (error) {
    try { await deleteObject(key); } catch (cleanupError) { console.error("[legal-ops] document cleanup failed", cleanupError); }
    console.error("[legal-ops] document record creation failed", error);
    return NextResponse.json({ error: "DOCUMENT_SAVE_FAILED" }, { status: 500 });
  }

  const { ipAddress, userAgent } = describeRequest(request.headers);
  await logAudit({ actorId: actor.admin.id, action: "MATTER_DOCUMENT_UPLOADED", entityType: "Document", entityId: document.id, ipAddress, userAgent, metadata: { matterId, mediaId: document.mediaId, kind, sizeBytes: file.size, mimeType: validation.mimeType } });
  await db.activities.create({ data: { matterId, kind: "NOTE", title: "Document uploaded: " + title, description: kind, status: "COMPLETED", createdById: actor.admin.id } });
  return NextResponse.json({ id: document.id, title: document.title }, { status: 201 });
}
