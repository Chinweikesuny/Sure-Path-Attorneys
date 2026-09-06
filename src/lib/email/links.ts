import { siteConfig } from "@/lib/site";

/**
 * Absolute-URL helpers for transactional email (Phase 19). Admin/firm links use
 * the configured public origin so emails work in any environment.
 */

/** The public origin used to build absolute links (NEXT_PUBLIC_SITE_URL wins). */
export function siteBaseUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL || siteConfig.url).replace(/\/+$/, "");
}

/** An absolute `/admin/...` link from a path like "enquiries/<id>". */
export function adminUrl(path: string): string {
  return `${siteBaseUrl()}/admin/${path.replace(/^\/+/, "")}`;
}