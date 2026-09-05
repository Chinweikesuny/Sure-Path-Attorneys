/**
 * Shared types + constants for the Phase 16 administrator password flows.
 * Importable from client components (no server-only code).
 */

export type SecurityFieldErrors = {
  email?: string;
  currentPassword?: string;
  newPassword?: string;
  confirmPassword?: string;
};

export type SecurityFormState = {
  error?: string;
  ok?: boolean;
  message?: string;
  fieldErrors?: SecurityFieldErrors;
};

/** Uniform, non-enumerating response for a reset request submission. */
export const RESET_REQUEST_MESSAGE =
  "If that address belongs to an administrator, a password reset email has been sent.";

/** Reset link expiry (30 minutes), mirrored by the server-side store. */
export const RESET_LINK_ANNOTATION =
  "The link expires in 30 minutes and can only be used once.";

export const GENERIC_RESET_ERROR =
  "This password reset link is invalid or has expired. Request a new one from the sign-in page.";