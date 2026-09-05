import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

/**
 * Password hashing for administrator credential accounts (Phase 16).
 *
 * The stored format is byte-for-byte compatible with Better Auth's own
 * `emailAndPassword` hasher (@better-auth/utils/password, used by
 * `POST /sign-in/email`), so hashes produced here verify against native
 * Better Auth sign-in:
 *
 *   - `salt:key` (hex) where salt is 16 random bytes and the key is scrypt.
 *   - scrypt parameters: N=16384, r=16, p=1, dkLen=64 (libuv thread pool).
 *   - Passwords are NFKC-normalized before hashing (Unicode-aware).
 *
 * This module exists ONLY where Better Auth has no fitting endpoint: setting
 * or changing an administrator password mid-session can use its session
 * endpoints, but the self-service set/change and password-reset flows need
 * exact control of the credential Account row, audit trail and session
 * revocation without rotating the current session cookie. Replicating the
 * native format keeps a single verify path for `/sign-in/email`.
 *
 * The scrypt KDF is deliberately NOT SHA-256 (invitation/token hashing) and
 * never reuses reset tokens, invitation tokens or OAuth secrets.
 */

const SCRYPT_OPTIONS = { N: 16384, r: 16, p: 1, dkLen: 64, maxmem: 128 * 16384 * 16 * 2 };

function deriveKey(password: string, salt: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password.normalize("NFKC"), salt, SCRYPT_OPTIONS.dkLen, SCRYPT_OPTIONS, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}

/** Hash a password into Better Auth's `salt:key` scrypt representation. */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString("hex");
  const key = await deriveKey(password, salt);
  return `${salt}:${key.toString("hex")}`;
}

/** Constant-time verification of a password against a stored `salt:key` hash. */
export async function verifyPassword(hash: string, password: string): Promise<boolean> {
  const [salt, key] = hash.split(":");
  if (!salt || !key) return false;
  const expected = Buffer.from(key, "hex");
  const actual = await deriveKey(password, salt);
  if (expected.length !== actual.length) return false;
  return timingSafeEqual(expected, actual);
}

/**
 * Password policy for administrator passwords (Phase 16). Quantity over
 * composition: a minimum and maximum Unicode(ish)-aware length only — no
 * character-class requirements, matching the spec. Returns a user-facing
 * message on failure, or null when the password is acceptable.
 */
export function passwordPolicyError(
  password: string,
  confirmation: string,
): string | null {
  const length = Array.from(password).length;
  if (length < 10) {
    return "Password must be at least 10 characters.";
  }
  if (length > 128) {
    return "Password must be at most 128 characters.";
  }
  if (password !== confirmation) {
    return "Passwords do not match.";
  }
  return null;
}