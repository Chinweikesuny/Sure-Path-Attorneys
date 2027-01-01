import { siteConfig } from "@/lib/site";
import { locales as defaultLocales } from "@/i18n/routing";

/**
 * IndexNow instant URL submission for Bing, Yandex, Naver and Seznam.
 * (Google does not participate in IndexNow; Google discovers new/updated URLs
 * via the sitemap, hreflang links and Google Search Console.)
 *
 * The key below is public by design and must match `public/<key>.txt`.
 */
export const INDEXNOW_KEY = "c753359189cf48ffa76a1b25442dc921";

export const INDEXNOW_ENDPOINT = "https://api.indexnow.org/indexnow";

const MAX_URLS_PER_BATCH = 10_000;
const DEFAULT_TIMEOUT_MS = 8_000;

export type IndexNowPayload = {
  host: string;
  key: string;
  keyLocation: string;
  urlList: string[];
};

/**
 * IndexNow submissions are only meaningful for a real public origin — never
 * send localhost or reserved `.example`/`.test` URLs to search engines.
 */
export function isIndexNowEligibleOrigin(origin: string): boolean {
  try {
    const parsed = new URL(origin);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    if (host === "localhost" || host === "127.0.0.1" || host === "::1" || host === "[::1]") {
      return false;
    }
    return !(
      host.endsWith(".example") ||
      host.endsWith(".test") ||
      host.endsWith(".invalid") ||
      host.endsWith(".localhost")
    );
  } catch {
    return false;
  }
}

/** Expand logical paths (e.g. "/insights/my-slug") to canonical locale URLs. */
export function buildIndexNowUrls(
  logicalPaths: readonly string[],
  origin: string = siteConfig.url,
  locales: readonly string[] = defaultLocales,
): string[] {
  const cleanOrigin = origin.replace(/\/+$/, "");
  const urls = new Set<string>();

  for (const rawPath of logicalPaths) {
    if (!rawPath) continue;
    const trimmed = rawPath === "/" ? "" : rawPath.replace(/\/+$/, "");
    const suffix = trimmed === "" ? "" : trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
    for (const locale of locales) {
      const url = suffix ? `${cleanOrigin}/${locale}${suffix}` : `${cleanOrigin}/${locale}`;
      urls.add(url);
    }
  }
  return Array.from(urls);
}

export function buildIndexNowPayload(
  urls: readonly string[],
  origin: string = siteConfig.url,
  key: string = INDEXNOW_KEY,
): IndexNowPayload {
  const parsed = new URL(origin);
  return {
    host: parsed.host,
    key,
    keyLocation: `${parsed.origin}/${key}.txt`,
    urlList: Array.from(urls),
  };
}

function chunk<T>(items: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    out.push(items.slice(i, i + size));
  }
  return out;
}

export type IndexNowSubmitResult = {
  submitted: number;
  batches: number;
  skipped: boolean;
};

/**
 * Submit URLs to the shared IndexNow endpoint. Never throws: network failures,
 * non-2xx responses and timeouts are logged and ignored so CMS saves never fail.
 */
export async function submitIndexNowUrls(
  urls: readonly string[],
  options: {
    origin?: string;
    fetchImpl?: typeof fetch;
    timeoutMs?: number;
    endpoint?: string;
  } = {},
): Promise<IndexNowSubmitResult> {
  const origin = (options.origin ?? siteConfig.url).replace(/\/+$/, "");
  if (!isIndexNowEligibleOrigin(origin) || urls.length === 0) {
    return { submitted: 0, batches: 0, skipped: true };
  }

  const expectedHost = new URL(origin).host;
  const sameOriginUrls = Array.from(
    new Set(
      urls.filter((url) => {
        try {
          return new URL(url).host === expectedHost;
        } catch {
          return false;
        }
      }),
    ),
  );
  if (sameOriginUrls.length === 0) {
    return { submitted: 0, batches: 0, skipped: true };
  }

  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const endpoint = options.endpoint ?? INDEXNOW_ENDPOINT;
  const batches = chunk(sameOriginUrls, MAX_URLS_PER_BATCH);
  let submitted = 0;
  let sentBatches = 0;

  for (const batch of batches) {
    try {
      const response = await fetchImpl(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify(buildIndexNowPayload(batch, origin)),
        signal: AbortSignal.timeout(timeoutMs),
      });
      sentBatches += 1;
      if (response.ok) {
        submitted += batch.length;
      } else {
        console.warn(
          `[indexnow] Submission returned HTTP ${response.status} for ${batch.length} URL(s)`,
        );
      }
    } catch (error) {
      console.warn("[indexnow] Submission failed:", error instanceof Error ? error.message : error);
    }
  }

  return { submitted, batches: sentBatches, skipped: false };
}
