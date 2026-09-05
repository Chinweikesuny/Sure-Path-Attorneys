import { generateToken, hashToken } from "@/lib/auth/tokens";

/**
 * Newsletter token helpers (Phase 15).
 *
 * The public confirmation and unsubscribe flows both use single-use, expiring,
 * high-entropy tokens. Only SHA-256 hashes are persisted on the Subscriber
 * row; the plaintext tokens travel exclusively inside the confirmation email.
 * This file is a thin, newsletter-specific wrapper around the shared token
 * primitives so the two flows share one convention (and one rollover point for
 * expiry policy).
 */

/** How long a confirmation link remains valid (7 days). */
export const CONFIRM_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/** How long a tokenized unsubscribe link remains valid (365 days). */
export const UNSUBSCRIBE_TOKEN_TTL_MS = 365 * 24 * 60 * 60 * 1000;

/** Mint a fresh plaintext newsletter token (32 bytes, base64url). */
export function generateNewsletterToken(): string {
  return generateToken();
}

/** SHA-256 hash of a newsletter token — the only form ever persisted. */
export function hashNewsletterToken(token: string): string {
  return hashToken(token);
}

/** Absolute expiry instant for a token living `ttlMs` from now. */
export function newsletterTokenExpiry(ttlMs: number): Date {
  return new Date(Date.now() + ttlMs);
}

/** Whether a stored token expiry has passed. */
export function isTokenExpired(expiresAt: Date | null): boolean {
  return expiresAt === null || expiresAt.getTime() <= Date.now();
}