import { NextResponse } from "next/server";
import { MediaKind, MediaVisibility } from "@prisma/client";
import { assertPermission } from "@/lib/auth/session";
import { describeRequest, logAudit } from "@/lib/auth/audit";
import { db } from "@/lib/db";
import { storageConfigError } from "@/lib/storage/config";
import { deleteObject, getStorageBackend, publicObjectUrl } from "@/lib/storage";
import { buildObjectKey, assertValidObjectKey } from "@/lib/storage/keys";
import { UPLOAD_POLICY, validateUpload } from "@/lib/storage/validate";
import { sniffObject } from "@/lib/storage/sniff";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * POST /api/admin/media
 *
 * Multipart upload. The route authenticates the administrator (MEDIA_UPLOAD),
 * parses the file + metadata, verifies the actual binary content server-side
 * (MIME sniffing, extension match, size limits, category whitelist), stores the
 * object under a server-generated namespace key, persists the Media row and
 * writes an audit event. The browser's declared MIME type is never trusted.
 */
export async function POST(request: Request) {
  const actor = await assertPermission("MEDIA_UPLOAD");
  if (!actor) {
    return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  }

  // In production an invalid provider is a hard configuration error: uploads
  // must never silently land on the local filesystem.
  const configError = storageConfigError();
  if (configError) {
    console.error("[storage] provider misconfiguration", configError);
    return NextResponse.json({ error: "STORAGE_NOT_CONFIGURED" }, { status: 503 });
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: "INVALID_BODY" }, { status: 400 });
  }

  const fields = {
    kind: "",
    visibility: "PUBLIC",
    title: "",
    alt: "",
    description: "",
  } as Record<string, string>;

  formData.forEach((value, key) => {
    if (typeof value === "string" && key in fields) {
      fields[key] = value;
    }
  });

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "MISSING_FILE" }, { status: 400 });
  }

  const kindRaw = (fields.kind || "GENERAL_IMAGE").toUpperCase();
  const kind: MediaKind = Object.values(MediaKind).includes(kindRaw as MediaKind)
    ? (kindRaw as MediaKind)
    : MediaKind.GENERAL_IMAGE;
  const visibility: MediaVisibility =
    (fields.visibility || "PUBLIC").toUpperCase() === "PRIVATE"
      ? MediaVisibility.PRIVATE
      : MediaVisibility.PUBLIC;

  if (kind === MediaKind.CV && visibility === MediaVisibility.PUBLIC) {
    return NextResponse.json({ error: "CV_MUST_BE_PRIVATE" }, { status: 400 });
  }

  const buffer = new Uint8Array(await file.arrayBuffer());
  const sizeBytes = file.size || buffer.byteLength;

  const sniffed = sniffObject(buffer);
  const verifiedType = sniffed.mimeType;
  if (!verifiedType) {
    return NextResponse.json({ error: "UNSUPPORTED_FILE" }, { status: 400 });
  }

  const validation = validateUpload({
    kind,
    originalFilename: file.name,
    mimeType: verifiedType,
    sizeBytes,
    policy: UPLOAD_POLICY,
  });
  if (!validation.valid) {
    return NextResponse.json({ error: validation.error.toUpperCase() }, { status: 400 });
  }

  const key = buildObjectKey({ kind, originalFilename: file.name });
  try {
    assertValidObjectKey(key);
  } catch {
    return NextResponse.json({ error: "INVALID_KEY" }, { status: 400 });
  }

  // Resolve the public URL BEFORE storing the object so we never write an
  // object we cannot reference. A PUBLIC asset must have a usable public URL;
  // without STORAGE_PUBLIC_BASE_URL (S3) this is a configuration error, not a
  // silent fallback to the raw object key.
  let url: string;
  if (visibility === MediaVisibility.PUBLIC) {
    try {
      url = publicObjectUrl(key);
    } catch {
      console.error(
        "[media] public upload rejected: STORAGE_PUBLIC_BASE_URL is not configured",
        { key },
      );
      return NextResponse.json({ error: "PUBLIC_URL_NOT_CONFIGURED" }, { status: 503 });
    }
  } else {
    url = key;
  }

  try {
    const { backend } = getStorageBackend();
    await backend.putObject({ key, body: buffer, contentType: verifiedType });
  } catch {
    return NextResponse.json({ error: "STORAGE_UPLOAD_FAILED" }, { status: 500 });
  }

  const { ipAddress, userAgent } = describeRequest(request.headers);

  let width: number | null = null;
  let height: number | null = null;
  if (verifiedType.startsWith("image/")) {
    width = "width" in sniffed ? sniffed.width : null;
    height = "height" in sniffed ? sniffed.height : null;
  }

  let media: { id: string; url: string };
  try {
    media = await db.media.create({
      data: {
        kind,
        visibility,
        title: fields.title || file.name,
        alt: fields.alt || null,
        description: fields.description || null,
        url,
        objectKey: key,
        originalFilename: file.name,
        mimeType: verifiedType,
        sizeBytes,
        width,
        height,
        uploadedById: actor.admin.id,
      },
      select: { id: true, url: true },
    });
  } catch (error) {
    // Compensating cleanup: the object was already written. If the Media row
    // cannot be created, remove the object so no orphaned asset is left behind.
    // The original DB error is preserved for server-side diagnosis and never
    // surfaced to the client.
    console.error("[media] failed to create Media row; removing stored object", { key, error });
    try {
      await deleteObject(key);
    } catch (cleanupError) {
      console.error(
        "[media] compensating object delete ALSO failed; orphaned object remains",
        { key, cleanupError },
      );
    }
    return NextResponse.json({ error: "UPLOAD_FAILED" }, { status: 500 });
  }

  await logAudit({
    actorId: actor.admin.id,
    action: "MEDIA_UPLOADED",
    entityType: "Media",
    entityId: media.id,
    ipAddress,
    userAgent,
    metadata: { kind, visibility, sizeBytes, mimeType: verifiedType, objectKey: key },
  });

  return NextResponse.json({ id: media.id, url: media.url }, { status: 201 });
}