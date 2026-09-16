import "server-only";
import { MediaKind, MediaVisibility } from "@prisma/client";
import { db } from "@/lib/db";
import { deleteObject, getStorageBackend } from "@/lib/storage";
import { buildObjectKey, assertValidObjectKey } from "@/lib/storage/keys";
import { UPLOAD_POLICY, validateUpload } from "@/lib/storage/validate";
import { sniffObject } from "@/lib/storage/sniff";

/**
 * Server-side CV ingestion used by the PUBLIC jobs application form.
 *
 * A candidate-submitted CV is stored as a PRIVATE media object (never public),
 * validated against the same sniffed-binary policy as admin uploads, and
 * linked to the created application. The object is only ever retrievable
 * through the authorized admin signed-URL endpoint requiring CAREER_VIEW.
 *
 * Callers are responsible for rolling back the media row + object if the
 * surrounding application creation fails; this function performs its own
 * compensating cleanup if Media-row creation fails after the object was stored.
 */
export type CvIngestionErrorCode = "not-pdf" | "too-large" | "store-failed" | "save-failed";

export async function ingestApplicationCv(file: File): Promise<
  | { ok: true; mediaId: string; url: string; objectKey: string }
  | { ok: false; code: CvIngestionErrorCode }
> {
  const buffer = new Uint8Array(await file.arrayBuffer());
  const sizeBytes = file.size || buffer.byteLength;

  const sniffed = sniffObject(buffer);
  const mimeType = sniffed.mimeType;
  if (!mimeType) {
    return { ok: false, code: "not-pdf" };
  }

  const validation = validateUpload({
    kind: MediaKind.CV,
    originalFilename: file.name,
    mimeType,
    sizeBytes,
    policy: UPLOAD_POLICY,
  });
  if (!validation.valid) {
    return { ok: false, code: "too-large" };
  }

  const key = buildObjectKey({ kind: MediaKind.CV, originalFilename: file.name });
  try {
    assertValidObjectKey(key);
  } catch {
    return { ok: false, code: "store-failed" };
  }

  try {
    const { backend } = getStorageBackend();
    await backend.putObject({ key, body: buffer, contentType: mimeType });
  } catch {
    return { ok: false, code: "store-failed" };
  }

  let media: { id: string; url: string };
  try {
    media = await db.media.create({
      data: {
        kind: MediaKind.CV,
        visibility: MediaVisibility.PRIVATE,
        title: file.name,
        url: key,
        objectKey: key,
        originalFilename: file.name,
        mimeType,
        sizeBytes,
      },
      select: { id: true, url: true },
    });
  } catch {
    await rollbackStoredObject(key);
    return { ok: false, code: "save-failed" };
  }

  return { ok: true, mediaId: media.id, url: media.url, objectKey: key };
}

/** Removing an object we just stored when its Media row could not be created. */
async function rollbackStoredObject(key: string): Promise<void> {
  try {
    await deleteObject(key);
  } catch (error) {
    console.error("[cv] failed to remove orphaned CV object", error);
  }
}