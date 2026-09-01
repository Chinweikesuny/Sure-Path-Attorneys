import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * Token cryptography helpers.
 *
 * Invitation/acceptance tokens are single-use, high-entropy, delivered
 * out-of-band (email/URL in a future phase) and never stored in plaintext.
 * Only a SHA-256 hash is persisted; comparisons are constant-time to avoid
 * leaking token equality through timing.
 */

export function generateToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** Constant-time comparison of two token hashes (hex strings). */
export function hashesMatch(a: string, b: string): boolean {
  const aBuf = Buffer.from(a, "utf8");
  const bBuf = Buffer.from(b, "utf8");
  if (aBuf.length !== bBuf.length) return false;
  return timingSafeEqual(aBuf, bBuf);
}

/** Constant-time comparison of two plaintext secrets (e.g. bootstrap token). */
export function secretsMatch(candidate: string, expected: string): boolean {
  const a = createHash("sha256").update(candidate).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}