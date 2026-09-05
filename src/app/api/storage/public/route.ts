import { NextResponse } from "next/server";
import { isStorageConfigured, storageConfigError } from "@/lib/storage/config";
import { getStorageBackend } from "@/lib/storage";
import { verifyKey } from "@/lib/storage/local";
import { assertValidObjectKey } from "@/lib/storage/keys";
import { db } from "@/lib/db";

export const runtime = "nodejs";

/** Header-safe MIME value (rejects any value that could smuggle headers). */
function safeContentType(value: string | null | undefined): string {
  if (value && /^[a-zA-Z0-9][a-zA-Z0-9!#$&^_.+-]*\/[a-zA-Z0-9!#$&^_.+-]*$/.test(value)) {
    return value;
  }
  return "application/octet-stream";
}

export async function GET(request: Request) {
  const configError = storageConfigError();
  if (configError) {
    console.error("[storage] provider misconfiguration", configError);
    return NextResponse.json({ error: "Storage is not configured." }, { status: 503 });
  }
  if (isStorageConfigured()) {
    // Real object storage is configured: this mock endpoint is disabled.
    return NextResponse.json({ error: "Not available." }, { status: 404 });
  }

  const { searchParams } = new URL(request.url);
  const key = searchParams.get("key");
  const expires = searchParams.get("expires");
  const sig = searchParams.get("sig");
  const filename = searchParams.get("filename");

  if (!key || key.length > 300) {
    return NextResponse.json({ error: "Missing object key." }, { status: 400 });
  }

  let actorKey = "";
  try {
    assertValidObjectKey(key);
    actorKey = key;
  } catch {
    return NextResponse.json({ error: "Invalid object key." }, { status: 400 });
  }

  const media = await db.media.findFirst({
    where: { objectKey: actorKey },
    select: { visibility: true, mimeType: true },
  });

  if (expires && sig) {
    const expiresAt = Number(expires);
    if (!Number.isFinite(expiresAt) || !verifyKey(key, expiresAt, sig)) {
      return NextResponse.json({ error: "Expired or invalid URL." }, { status: 403 });
    }
  } else {
    if (!media || media.visibility !== "PUBLIC") {
      return NextResponse.json({ error: "Not found." }, { status: 404 });
    }
  }

  const { backend } = getStorageBackend();
  const object = await backend.readObject?.(actorKey);
  if (!object) {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }

  const headers: Record<string, string> = {
    "Content-Length": String(object.size),
    "Content-Type": safeContentType(media?.mimeType ?? null),
  };
  if (filename) {
    headers["Content-Disposition"] = `attachment; filename="${filename.replace(/["\r\n]/g, "")}"`;
  }
  return new NextResponse(new Uint8Array(object.body), { status: 200, headers });
}