/**
 * Minimal per-process, in-memory fixed-window rate limiter.
 *
 * This is deliberately simple: it is a Phase-6 guard against obvious,
 * uncontrolled repeated public CV ingestion on a single-instance deployment.
 * It is NOT a distributed limiter (process-local state, resets on restart).
 * Use Memcached/Redis-backed throttling if multi-instance enforcement is
 * eventually required.
 */

type Window = {
  count: number;
  resetAt: number;
};

const windows = new Map<string, Window>();
const MAX_WINDOWS = 10_000;

export type RateLimitResult =
  | { ok: true }
  | { ok: false; retryAfterSeconds: number };

export function consumeRateLimit(
  key: string,
  opts: { limit: number; windowMs: number },
): RateLimitResult {
  const now = Date.now();
  let entry = windows.get(key);
  if (!entry || now >= entry.resetAt) {
    entry = { count: 0, resetAt: now + opts.windowMs };
  }
  entry.count += 1;
  windows.set(key, entry);

  // Bound memory: drop expired windows, then (worst case) clear the map.
  if (windows.size > MAX_WINDOWS) {
    for (const [existingKey, existing] of windows) {
      if (now >= existing.resetAt) windows.delete(existingKey);
    }
    if (windows.size > MAX_WINDOWS) windows.clear();
  }

  if (entry.count > opts.limit) {
    return {
      ok: false,
      retryAfterSeconds: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)),
    };
  }
  return { ok: true };
}

/** Best-effort client identity from request headers (first X-Forwarded-For hop). */
export function clientIp(requestHeaders: Headers): string {
  const forwarded = requestHeaders.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return requestHeaders.get("x-real-ip") || "unknown";
}