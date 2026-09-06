/**
 * Image source classification for `next/image`.
 *
 * Next's <Image> may only touch same-origin URLs and cross-origin hosts listed
 * in `images.remotePatterns`. Media covers can live in local mock storage
 * (same-origin `/api/storage/public?...`), on an S3-compatible public base URL,
 * or be a legacy arbitrary external URL. This helper is pure (no server-only)
 * so components can decide at render time whether to use <Image> or fall back
 * to a plain <img>.
 */

export function storagePublicBaseUrl(): string {
  return (process.env.STORAGE_PUBLIC_BASE_URL ?? "").replace(/\/+$/, "");
}

/** Same-origin public image (static asset or the local storage route). */
export function isSameOriginPublicImage(url: string): boolean {
  return url.startsWith("/") && !url.startsWith("//");
}

/** URL served by the configured public storage base (S3-compatible). */
export function isManagedStorageUrl(url: string): boolean {
  const base = storagePublicBaseUrl();
  return Boolean(base && url.startsWith(base));
}

/**
 * True when <Image> is safe for this URL, false when the fallback <img> must
 * be rendered (legacy arbitrary external hosts are not in remotePatterns).
 */
export function canUseNextImage(url: string | null | undefined): boolean {
  if (!url) return false;
  return isSameOriginPublicImage(url) || isManagedStorageUrl(url);
}