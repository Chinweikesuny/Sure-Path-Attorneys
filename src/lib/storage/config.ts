import "server-only";

export type StorageConfig = {
  provider: "s3" | "local" | "static";
  endpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  publicBaseUrl: string;
  forcePathStyle: boolean;
};

export const STORAGE_DEV_FALLBACK_SECRET = "surepath-local-storage-dev-secret";

const IS_PRODUCTION = process.env.NODE_ENV === "production";

type ProviderResolution =
  | { provider: "s3" }
  | { provider: "local" }
  | { provider: "static" }
  | { provider: "error"; reason: string };

function hasS3Credentials(): boolean {
  return Boolean(
    process.env.STORAGE_ACCESS_KEY_ID &&
      process.env.STORAGE_SECRET_ACCESS_KEY &&
      process.env.STORAGE_BUCKET,
  );
}

/**
 * Resolves the effective storage provider.
 *
 * `STORAGE_PROVIDER` is authoritative and must be one of:
 *   - "s3"     require a fully configured S3-compatible backend
 *   - "local"  the on-disk mock backend (development/tests only)
 *   - "static" read-only public assets served from /public (deployed). No uploads.
 *   - "auto"   (default) s3 when the three S3 credentials are set, otherwise
 *              local — EXCEPT in production, where an unconfigured provider is
 *              a hard error, never a silent fallback to the filesystem.
 *
 * Production must never silently operate on `.local-storage/`. Selecting
 * "local" in production, or running production without S3 credentials, is
 * rejected here so every storage consumer fails clearly.
 */
function resolveProvider(): ProviderResolution {
  const explicit = (process.env.STORAGE_PROVIDER ?? "").trim().toLowerCase();

  if (explicit === "s3") {
    if (!hasS3Credentials()) {
      return {
        provider: "error",
        reason:
          "STORAGE_PROVIDER=s3 is set but STORAGE_ACCESS_KEY_ID, STORAGE_SECRET_ACCESS_KEY and STORAGE_BUCKET must all be configured.",
      };
    }
    return { provider: "s3" };
  }

  if (explicit === "static") {
    return { provider: "static" };
  }

  if (explicit === "local") {
    if (IS_PRODUCTION) {
      return {
        provider: "error",
        reason: "STORAGE_PROVIDER=local (filesystem mock storage) is forbidden in production.",
      };
    }
    return { provider: "local" };
  }

  if (explicit && explicit !== "auto") {
    return { provider: "error", reason: `Unknown STORAGE_PROVIDER "${process.env.STORAGE_PROVIDER}".` };
  }

  // "auto" / unset: detect from credentials, but never fall back in production.
  if (hasS3Credentials()) return { provider: "s3" };
  if (IS_PRODUCTION) {
    return {
      provider: "error",
      reason:
        "Object storage is not configured for production (STORAGE_ACCESS_KEY_ID, STORAGE_SECRET_ACCESS_KEY and STORAGE_BUCKET are required or an explicit STORAGE_PROVIDER=s3/static must be set).",
    };
  }
  return { provider: "local" };
}

/** True only when a real S3-compatible backend is selected. */
export function isStorageConfigured(): boolean {
  return resolveProvider().provider === "s3";
}

/** Safe, human-readable configuration error, or null when the provider is valid. */
export function storageConfigError(): string | null {
  const resolution = resolveProvider();
  return resolution.provider === "error" ? resolution.reason : null;
}

/**
 * Resolves the active storage configuration.
 *
 * Throws on an invalid/forbidden provider so backend consumers fail loudly
 * instead of silently using local filesystem storage in production.
 */
export function getStorageConfig(): StorageConfig {
  const resolution = resolveProvider();
  if (resolution.provider === "error") {
    throw new Error(resolution.reason);
  }

  if (resolution.provider === "s3") {
    return {
      provider: "s3",
      endpoint: process.env.STORAGE_ENDPOINT ?? "",
      region: process.env.STORAGE_REGION ?? "auto",
      bucket: process.env.STORAGE_BUCKET ?? "",
      accessKeyId: process.env.STORAGE_ACCESS_KEY_ID ?? "",
      secretAccessKey: process.env.STORAGE_SECRET_ACCESS_KEY ?? "",
      publicBaseUrl: (process.env.STORAGE_PUBLIC_BASE_URL ?? "").replace(/\/+$/, ""),
      forcePathStyle: true,
    };
  }

  if (resolution.provider === "static") {
    return {
      provider: "static",
      endpoint: "",
      region: "static",
      bucket: "static",
      accessKeyId: "",
      secretAccessKey: "",
      publicBaseUrl: (process.env.STORAGE_PUBLIC_BASE_URL ?? "").replace(/\/+$/, ""),
      forcePathStyle: true,
    };
  }

  return {
    provider: "local",
    endpoint: "",
    region: "local",
    bucket: "local",
    accessKeyId: "",
    secretAccessKey: "",
    publicBaseUrl: "",
    forcePathStyle: true,
  };
}

/** Convenience status flag for callers that only need configured vs local. */
export function storageStatus(): "configured" | "local" | "static" {
  const resolution = resolveProvider();
  if (resolution.provider === "error") throw new Error(resolution.reason);
  if (resolution.provider === "s3") return "configured";
  if (resolution.provider === "static") return "static";
  return "local";
}