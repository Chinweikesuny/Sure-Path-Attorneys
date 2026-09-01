import { createAuthClient } from "better-auth/react";

/**
 * Browser-side Auth client. Safe to import in client components.
 * Uses the current origin as the base URL (works for localhost and the
 * production domain alike). The server auth instance lives in `@/lib/auth`.
 */
export const authClient = createAuthClient();