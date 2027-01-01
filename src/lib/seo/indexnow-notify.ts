import { after } from "next/server";
import { siteConfig } from "@/lib/site";
import {
  buildIndexNowUrls,
  isIndexNowEligibleOrigin,
  submitIndexNowUrls,
} from "@/lib/seo/indexnow";

/**
 * Schedule non-blocking IndexNow pings after a CMS mutation commits.
 * No-op in local development / test environments (non-public origin).
 */
export function scheduleIndexNowNotification(logicalPaths: readonly string[]): void {
  if (logicalPaths.length === 0 || !isIndexNowEligibleOrigin(siteConfig.url)) return;
  const urls = buildIndexNowUrls(logicalPaths, siteConfig.url);

  try {
    after(async () => {
      await submitIndexNowUrls(urls, { origin: siteConfig.url });
    });
  } catch {
    // Fallback when invoked outside an active Next.js request scope.
    void submitIndexNowUrls(urls, { origin: siteConfig.url }).catch(() => {});
  }
}
