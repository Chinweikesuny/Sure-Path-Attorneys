import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { db } from "@/lib/db";
import { authorizeUserCreation, onSessionCreated, onSessionDeleted } from "@/lib/auth/hooks";
import { betterAuthRateLimitStorage } from "@/lib/rate-limit";

export const appName = "Sure Path Attorneys";

function baseUrl(): string {
  return (
    process.env.AUTH_URL?.replace(/\/$/, "") ||
    process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") ||
    "http://localhost:3000"
  );
}

function trustedOrigins(): string[] {
  const origins = new Set<string>([
    baseUrl(),
    process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") ?? "",
    process.env.AUTH_URL?.replace(/\/$/, "") ?? "",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "https://surepathattorneys.com",
    "https://www.surepathattorneys.com",
    "https://sure-path-attorneys.vercel.app",
  ]);
  origins.delete("");
  return [...origins];
}

const googleClientId = process.env.AUTH_GOOGLE_ID;
const googleClientSecret = process.env.AUTH_GOOGLE_SECRET;
const googleConfigured = Boolean(googleClientId && googleClientSecret);

if (!process.env.AUTH_SECRET) {
  throw new Error(
    "AUTH_SECRET is not set. Generate a long random value and add it to your environment.",
  );
}

export const auth = betterAuth({
  appName,
  baseURL: baseUrl(),
  secret: process.env.AUTH_SECRET,
  trustedOrigins: trustedOrigins(),
  database: prismaAdapter(db, { provider: "postgresql" }),
  // Administrators authenticate with Google OAuth as the primary method.
  // Phase 16 adds an optional email/password credential for each
  // administrator (self-service set/change and reset flows).
  emailAndPassword: {
    enabled: true,
    // There is no public registration path: the email/password capability is
    // for existing administrators only. Credential Accounts are created
    // exclusively by the admin security / reset flows in this codebase.
    disableSignUp: true,
    minPasswordLength: 10,
    maxPasswordLength: 128,
  },
  socialProviders: {
    ...(googleConfigured
      ? {
          google: {
            clientId: googleClientId as string,
            clientSecret: googleClientSecret as string,
          },
        }
      : {}),
  },
  session: {
    // 7-day sliding session; refreshed at most once per day on activity.
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 24,
  },
  advanced: {
    // Secure cookies in production; plain HTTP on localhost needs non-secure.
    secureCookies: process.env.NODE_ENV === "production",
    cookiePrefix: "surepath",
  },
  rateLimit: {
    enabled: true,
    customStorage: betterAuthRateLimitStorage,
    window: 60,
    max: 120,
    customRules: {
      // Tighten the OAuth entry points to blunt credential-stuffing / spray.
      "/sign-in/social": { window: 60, max: 10 },
      "/sign-in/google": { window: 60, max: 10 },
      "/bootstrap": { window: 60, max: 5 },
      // Tighten the password entry point (Phase 16): ~10 attempts/min against
      // the same bucketing behaviour as the OAuth rules above.
      "/sign-in/email": { window: 60, max: 10 },
    },
  },
  databaseHooks: {
    user: {
      create: {
        before: authorizeUserCreation,
      },
    },
    session: {
      create: {
        after: onSessionCreated,
      },
      delete: {
        after: onSessionDeleted,
      },
    },
  },
});

export { googleConfigured };