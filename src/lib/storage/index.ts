import "server-only";
import path from "node:path";
import { getStorageConfig, type StorageConfig } from "@/lib/storage/config";
import { S3StorageBackend } from "@/lib/storage/s3";
import { LocalStorageBackend } from "@/lib/storage/local";

export type StorageBackend = {
  putObject(input: { key: string; body: Uint8Array; contentType: string }): Promise<void>;
  deleteObject(key: string): Promise<void>;
  exists(key: string): Promise<boolean>;
  publicUrl(key: string): string;
  signedUrl(key: string, opts: { expiresIn: number; filename?: string }): string | Promise<string>;
  readObject?(key: string): Promise<{ body: Uint8Array; size: number } | null>;
};

class StaticStorageBackend implements StorageBackend {
  constructor(private baseUrl: string) {}

  async putObject(): Promise<void> {
    throw new Error("STATIC_STORAGE_READ_ONLY");
  }
  async deleteObject(): Promise<void> {
    // No-op: static assets are deployed files.
  }
  async exists(): Promise<boolean> {
    return true;
  }
  publicUrl(key: string): string {
    const safe = key.split("/").map(encodeURIComponent).join("/");
    return this.baseUrl ? `${this.baseUrl}/${safe}` : `/media/${safe}`;
  }
  signedUrl(key: string): string {
    return this.publicUrl(key);
  }
  async readObject(key: string): Promise<{ body: Uint8Array; size: number } | null> {
    try {
      const { readFile, stat } = await import("node:fs/promises");
      const abs = path.join(process.cwd(), "public", "media", ...key.split("/"));
      const [body, s] = await Promise.all([readFile(abs), stat(abs)]);
      return { body: new Uint8Array(body), size: s.size };
    } catch {
      return null;
    }
  }
}

let cachedBackend: StorageBackend | null = null;

export function getStorageBackend(): { backend: StorageBackend; config: StorageConfig } {
  const config = getStorageConfig();
  if (!cachedBackend) {
    cachedBackend =
      config.provider === "s3"
        ? new S3StorageBackend(config)
        : config.provider === "static"
          ? new StaticStorageBackend(config.publicBaseUrl)
          : new LocalStorageBackend();
  }
  return { backend: cachedBackend, config };
}

export type StorageStatus = {
  status: "configured" | "local" | "static";
  provider: string;
  bucket: string;
  endpoint: string;
  publicBaseUrl: string;
};

export function getStorageStatus(): StorageStatus {
  const config = getStorageConfig();
  return {
    status: config.provider === "s3" ? "configured" : config.provider === "static" ? "static" : "local",
    provider: config.provider,
    bucket: config.bucket,
    endpoint: config.endpoint,
    publicBaseUrl: config.publicBaseUrl,
  };
}

export async function uploadObject(input: {
  key: string;
  body: Uint8Array;
  contentType: string;
}): Promise<void> {
  const { backend } = getStorageBackend();
  await backend.putObject(input);
}

export async function deleteObject(key: string): Promise<void> {
  const { backend } = getStorageBackend();
  await backend.deleteObject(key);
}

export async function objectExists(key: string): Promise<boolean> {
  const { backend } = getStorageBackend();
  return backend.exists(key);
}

export function publicObjectUrl(key: string): string {
  const { backend } = getStorageBackend();
  return backend.publicUrl(key);
}

export async function signedObjectUrl(
  key: string,
  opts: { expiresIn: number; filename?: string },
): Promise<string> {
  const { backend } = getStorageBackend();
  return backend.signedUrl(key, opts);
}

export async function readObject(
  key: string,
): Promise<{ body: Uint8Array; size: number } | null> {
  const { backend } = getStorageBackend();
  if (!backend.readObject) return null;
  return backend.readObject(key);
}