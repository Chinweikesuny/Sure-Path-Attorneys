/**
 * Pure, testable environment validation.
 *
 * This module must stay framework-free (no `server-only`, no Next imports) so
 * unit tests can exercise it directly. It distinguishes three modes:
 *
 *  - development:            local dev (`npm run dev`).
 *  - production-local:       `NODE_ENV=production` but the origin is still a
 *                            local/dev host (http://localhost or an `.example`
 *                            placeholder domain) — used for local production
 *                            smoke tests; enforcement is relaxed.
 *  - production:             a real public origin. Hard rules apply so the site
 *                            never silently ships with placeholder origins,
 *                            missing secrets or unconfigured integrations.
 *
 * Validation is checked at runtime (server startup / health endpoints), NOT at
 * build time, so a local production build does not hard-fail on credentials
 * that only exist in the real deployment environment.
 */

export type EnvMode = "development" | "production-local" | "production";

export type EnvRecord = NodeJS.ProcessEnv;

export type EnvironmentViolation = {
  field: string;
  message: string;
};

const LOCAL_ORIGIN_PATTERN = /^https?:\/\/(localhost|127\.0\.0\.1|\[\:\:1\])/;
const EXAMPLE_ORIGIN_PATTERN = /\.example(?::\d+)?$/;

export function envMode(env: EnvRecord, nodeEnv = env.NODE_ENV): EnvMode {
  if (nodeEnv !== "production") return "development";
  const origin = env.NEXT_PUBLIC_SITE_URL || "";
  const looksLocal =
    LOCAL_ORIGIN_PATTERN.test(origin) || EXAMPLE_ORIGIN_PATTERN.test(origin) || origin === "";
  return looksLocal ? "production-local" : "production";
}

function isNonEmpty(value: string | undefined): boolean {
  return typeof value === "string" && value.trim().length > 0;
}

/**
 * Returns every configuration violation for the environment. Empty list means
 * the environment is valid. Secret values are never echoed into messages.
 */
export function validateEnvironment(env: EnvRecord): EnvironmentViolation[] {
  const violations: EnvironmentViolation[] = [];
  const mode = envMode(env);

  const origin = env.NEXT_PUBLIC_SITE_URL;
  if (!isNonEmpty(origin)) {
    violations.push({
      field: "NEXT_PUBLIC_SITE_URL",
      message: "The public origin must be set so canonical URLs and metadata are absolute.",
    });
  } else if (mode === "production") {
    const originValue = origin as string;
    if (LOCAL_ORIGIN_PATTERN.test(originValue)) {
      violations.push({
        field: "NEXT_PUBLIC_SITE_URL",
        message: "Production must not advertise a localhost/127.0.0.1 origin as its canonical URL.",
      });
    } else if (EXAMPLE_ORIGIN_PATTERN.test(originValue)) {
      violations.push({
        field: "NEXT_PUBLIC_SITE_URL",
        message: "Production must use the firm's real domain, not the placeholder '.example' origin.",
      });
    }
  }

  if (mode === "production") {
    if (!isNonEmpty(env.AUTH_SECRET)) {
      violations.push({
        field: "AUTH_SECRET",
        message: "AUTH_SECRET is required in production for session signing.",
      });
    }
    if (
      !isNonEmpty(env.AUTH_GOOGLE_ID) ||
      !isNonEmpty(env.AUTH_GOOGLE_SECRET)
    ) {
      violations.push({
        field: "AUTH_GOOGLE_ID / AUTH_GOOGLE_SECRET",
        message: "Google sign-in credentials are required in production for admin authentication.",
      });
    }
    if (!isNonEmpty(env.DATABASE_URL)) {
      violations.push({
        field: "DATABASE_URL",
        message: "DATABASE_URL is required in production.",
      });
    }
    const provider = (env.STORAGE_PROVIDER ?? "").trim().toLowerCase();
    if (provider === "s3" || !provider) {
      if (!isNonEmpty(env.STORAGE_S3_REGION) || !isNonEmpty(env.STORAGE_S3_BUCKET)) {
        violations.push({
          field: "STORAGE_S3_*",
          message: "S3 bucket configuration is required when storage is not explicitly local.",
        });
      }
    }
  }

  return violations;
}

/** Human-readable one-line summary used for logs. Never includes secrets. */
export function formatEnvironmentViolations(violations: EnvironmentViolation[]): string {
  if (violations.length === 0) return "environment is healthy";
  return violations
    .map((v) => `${v.field}: ${v.message}; `)
    .join("")
    .trim();
}