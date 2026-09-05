import "server-only";
import { getSiteSettings } from "@/lib/site-settings";
import { siteConfig } from "@/lib/site";

/**
 * Admin read path for site settings.
 *
 * Returns the effective settings exactly as the public site consumes them, plus
 * the two environment/static-driven values (`url`, `locale`) that are shown
 * read-only in the editor because they are never stored in `SiteSetting`.
 */
export async function getAdminSettings() {
  const settings = await getSiteSettings();
  return {
    ...settings,
    url: siteConfig.url,
    locale: siteConfig.locale,
  };
}