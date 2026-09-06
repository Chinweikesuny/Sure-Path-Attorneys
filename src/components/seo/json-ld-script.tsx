import { headers } from "next/headers";
import { safeJsonLd } from "@/lib/seo/json-ld";

type JsonLdScriptProps = {
  /** Plain JSON-LD object. Serialized safely and embedded in a script tag. */
  data: unknown;
};

/**
 * Nonce-aware JSON-LD script tag.
 *
 * Reads the per-request `x-nonce` header set by `src/proxy.ts` and carries the
 * nonce onto the inline script element so a strict nonce-based CSP allows it.
 * When no nonce is present (static render / tests) the tag renders without one.
 */
export async function JsonLdScript({ data }: JsonLdScriptProps) {
  const requestHeaders = await headers();
  const nonce = requestHeaders.get("x-nonce");
  return (
    <script
      type="application/ld+json"
      {...(nonce ? { nonce } : {})}
      dangerouslySetInnerHTML={{ __html: safeJsonLd(data) }}
    />
  );
}