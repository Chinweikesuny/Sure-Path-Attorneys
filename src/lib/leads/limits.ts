/**
 * Premium report lead policy.
 *
 * The public premium-download form (Phase 8) guards itself with rate limits and
 * a duplicate-guard: the same (normalized) email may claim the same report at
 * most once per window, so honest re-downloads still work without growing the
 * leads table unboundedly. Pure and framework-free so it is unit-testable.
 */

import { APP_LIMITS } from "@/lib/app-limits";

export const PREMIUM_LEAD_LIMITS = {
  perIp: { limit: 10, windowMs: 60 * 60 * 1000 },
  perEmail: { limit: 3, windowMs: 24 * 60 * 60 * 1000 },
  /** Duplicate leads for the same report + email are suppressed within this window. */
  dedupWindowMs: 24 * 60 * 60 * 1000,
} as const;

export const PREMIUM_LEAD_FIELD_LIMITS = {
  name: 200,
  email: APP_LIMITS.application.email,
  organisation: 200,
} as const;

/** Normalized identity for email-scoped limits and dedup (trim + lowercase). */
export function normalizeLeadEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isValidLeadEmail(email: string): boolean {
  if (email.length > PREMIUM_LEAD_FIELD_LIMITS.email) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}