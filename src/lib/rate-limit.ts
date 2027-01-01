/**
 * Fixed-window rate limiting shared across Vercel instances through Upstash.
 * Local development and production-local smoke tests use a bounded in-memory
 * store; real production fails closed if Upstash is missing or unavailable.
 */

import { createHash } from "node:crypto";
import { Redis } from "@upstash/redis";
import { envMode } from "@/lib/env/validate";

type Window = {
  count: number;
  resetAt: number;
};

const windows = new Map<string, Window>();
const MAX_WINDOWS = 10_000;
const REDIS_KEY_PREFIX = "surepath:rate-limit:v1:";
const FIXED_WINDOW_SCRIPT = `
local count = redis.call("INCR", KEYS[1])
if count == 1 then
  redis.call("PEXPIRE", KEYS[1], ARGV[1])
end
return { count, redis.call("PTTL", KEYS[1]) }
`;

let redisClient: Redis | undefined;

export type RateLimitResult =
  | { ok: true }
  | { ok: false; retryAfterSeconds: number };

function getRedisClient(): Redis | null {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();

  if (!url && !token) {
    if (envMode(process.env) === "production") {
      throw new Error("Upstash Redis is required for production rate limiting.");
    }
    return null;
  }
  if (!url || !token) {
    throw new Error("Both Upstash Redis environment variables must be configured.");
  }

  redisClient ??= new Redis({ url, token });
  return redisClient;
}

function consumeLocalRateLimit(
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

export async function consumeRateLimit(
  key: string,
  opts: { limit: number; windowMs: number },
): Promise<RateLimitResult> {
  if (!Number.isInteger(opts.limit) || opts.limit < 1 || !Number.isFinite(opts.windowMs) || opts.windowMs < 1) {
    throw new RangeError("Rate-limit count and window must be positive.");
  }

  const redis = getRedisClient();
  if (!redis) return consumeLocalRateLimit(key, opts);

  const redisKey =
    REDIS_KEY_PREFIX + createHash("sha256").update(key).digest("hex");
  try {
    const script = redis.createScript<[number, number]>(FIXED_WINDOW_SCRIPT);
    const [count, ttlMs] = await script.eval([redisKey], [String(opts.windowMs)]);
    if (!Number.isFinite(count) || !Number.isFinite(ttlMs) || ttlMs < 0) {
      throw new Error("Upstash returned an invalid rate-limit result.");
    }
    if (count > opts.limit) {
      return {
        ok: false,
        retryAfterSeconds: Math.max(1, Math.ceil(ttlMs / 1000)),
      };
    }
    return { ok: true };
  } catch {
    console.error("[rate-limit] Upstash request failed; refusing the request.");
    throw new Error("Shared rate-limit storage is unavailable.");
  }
}

export const betterAuthRateLimitStorage = {
  async consume(key: string, rule: { window: number; max: number }) {
    const result = await consumeRateLimit(`better-auth:${key}`, {
      limit: rule.max,
      windowMs: rule.window * 1000,
    });
    return result.ok
      ? { allowed: true, retryAfter: null }
      : { allowed: false, retryAfter: result.retryAfterSeconds };
  },
};

export async function checkRateLimitStore(): Promise<void> {
  const redis = getRedisClient();
  if (!redis) return;
  try {
    await redis.ping();
  } catch {
    console.error("[rate-limit] Upstash health check failed.");
    throw new Error("Shared rate-limit storage is unavailable.");
  }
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