import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { envMode, validateEnvironment, formatEnvironmentViolations } from "@/lib/env/validate";
import { checkRateLimitStore } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/**
 * Lightweight unauthenticated health probe.
 *
 * Confirms the process is up and the database is reachable, and surfaces
 * environment configuration health (field names only — never values or
 * secrets). Returns 200 when healthy, 503 otherwise, with no-store so load
 * balancers always get a fresh answer.
 */
export async function GET() {
  let dbHealthy = false;
  try {
    await db.$queryRaw`SELECT 1`;
    dbHealthy = true;
  } catch {
    dbHealthy = false;
  }

  const productionMode = envMode(process.env) === "production";
  let rateLimitStoreHealthy = !productionMode;
  if (productionMode) {
    try {
      await checkRateLimitStore();
      rateLimitStoreHealthy = true;
    } catch {
      rateLimitStoreHealthy = false;
    }
  }

  const violations = validateEnvironment(process.env);
  const configHealthy = violations.length === 0;
  const healthy = dbHealthy && configHealthy && rateLimitStoreHealthy;

  const response = NextResponse.json(
    {
      status: healthy ? "healthy" : "unhealthy",
      database: dbHealthy ? "ok" : "unreachable",
      rateLimitStore: productionMode
        ? rateLimitStoreHealthy
          ? "ok"
          : "unreachable"
        : "not-required",
      config: {
        status: configHealthy ? "ok" : "misconfigured",
        // Production must not silently run misconfigured; non-production
        // (local dev / local production smoke) may legitimately use share
        // placeholder origins, so it degrades to informational only.
        productionCompliance: productionMode ? violations.length === 0 : "not-applicable",
        details: violations.map((v) => v.field),
      },
      timestamp: new Date().toISOString(),
    },
    { status: healthy ? 200 : 503 },
  );
  response.headers.set("Cache-Control", "no-store");

  if (productionMode && violations.length > 0) {
    console.error("[health] production environment violations", formatEnvironmentViolations(violations));
  }

  return response;
}