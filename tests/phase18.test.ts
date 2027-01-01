import { test } from "node:test";
import assert from "node:assert/strict";

import {
  envMode,
  validateEnvironment,
  formatEnvironmentViolations,
  type EnvRecord,
} from "@/lib/env/validate";
import { APP_LIMITS } from "@/lib/app-limits";
import {
  PREMIUM_LEAD_LIMITS,
  PREMIUM_LEAD_FIELD_LIMITS,
  normalizeLeadEmail,
  isValidLeadEmail,
} from "@/lib/leads/limits";
import { consumeRateLimit, clientIp } from "@/lib/rate-limit";
import {
  LEGAL_PAGES,
  legalPageHref,
} from "@/lib/legal/definitions";
import {
  safeJsonLd,
  absoluteUrl,
  organizationJsonLd,
  jobPostingJsonLd,
  articleJsonLd,
  reportJsonLd,
  personJsonLd,
} from "@/lib/seo/json-ld";
import { siteConfig } from "@/lib/site";

// ---------------------------------------------------------------------------
// Phase 18 — launch-readiness pure-module tests. No database access; these
// modules are deliberately framework-free so plain Node can exercise them.
// ---------------------------------------------------------------------------

const env = (values: Record<string, string | undefined>): EnvRecord =>
  ({ NODE_ENV: "development", ...values }) as EnvRecord;

test("envMode classifies development, production-local and production", () => {
  assert.equal(envMode(env({}), "development"), "development");
  assert.equal(envMode(env({ NODE_ENV: "production" })), "production-local");
  assert.equal(
    envMode(env({ NODE_ENV: "production", NEXT_PUBLIC_SITE_URL: "http://localhost:3000" })),
    "production-local",
  );
  assert.equal(
    envMode(env({ NODE_ENV: "production", NEXT_PUBLIC_SITE_URL: "https://surepathattorneys.example" })),
    "production-local",
  );
  assert.equal(
    envMode(
      env({ NODE_ENV: "production", NEXT_PUBLIC_SITE_URL: "https://www.surepathattorneys.ng" }),
    ),
    "production",
  );
});

test("validateEnvironment fails closed on missing public origin", () => {
  const violations = validateEnvironment(env({ NODE_ENV: "production" }));
  assert.ok(violations.some((v) => v.field === "NEXT_PUBLIC_SITE_URL"));
});

test("validateEnvironment treats localhost/.example origins as permissive production-local", () => {
  // A localhost origin under NODE_ENV=production is production-local (used for
  // local production smoke runs), so it must not raise an origin violation.
  const productionLocal = validateEnvironment(
    env({
      NODE_ENV: "production",
      NEXT_PUBLIC_SITE_URL: "http://localhost:3000",
      AUTH_SECRET: "x".repeat(32),
      AUTH_GOOGLE_ID: "google-id",
      AUTH_GOOGLE_SECRET: "google-secret",
      DATABASE_URL: "postgres://localhost:5432/surepath",
      STORAGE_PROVIDER: "local",
    }),
  );
  assert.deepEqual(productionLocal, []);
  assert.equal(envMode(env({ NODE_ENV: "production", NEXT_PUBLIC_SITE_URL: "http://localhost:3000" })), "production-local");
});

test("validateEnvironment requires production auth, database, storage and Upstash settings", () => {
  const violations = validateEnvironment(
    env({ NODE_ENV: "production", NEXT_PUBLIC_SITE_URL: "https://www.surepathattorneys.ng" }),
  );
  const fields = violations.map((v) => v.field);
  for (const expected of [
    "AUTH_URL",
    "AUTH_SECRET",
    "AUTH_GOOGLE_ID / AUTH_GOOGLE_SECRET",
    "DATABASE_URL",
    "UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN",
    "STORAGE_ACCESS_KEY_ID / STORAGE_SECRET_ACCESS_KEY / STORAGE_BUCKET",
    "STORAGE_PUBLIC_BASE_URL",
  ]) {
    assert.ok(fields.includes(expected), `expected ${expected} in ${fields.join(", ")}`);
  }
  for (const v of violations) {
    const message = v.message.toLowerCase();
    assert.equal(message.includes(process.env.AUTH_SECRET ?? ""), false);
  }

  const healthy = validateEnvironment(
    env({
      NODE_ENV: "production",
      NEXT_PUBLIC_SITE_URL: "https://www.surepathattorneys.ng",
      AUTH_URL: "https://www.surepathattorneys.ng",
      AUTH_SECRET: "x".repeat(32),
      AUTH_GOOGLE_ID: "google-id",
      AUTH_GOOGLE_SECRET: "google-secret",
      DATABASE_URL: "postgres://localhost:5432/surepath",
      UPSTASH_REDIS_REST_URL: "https://surepath.upstash.io",
      UPSTASH_REDIS_REST_TOKEN: "redis-token",
      STORAGE_ACCESS_KEY_ID: "storage-key",
      STORAGE_SECRET_ACCESS_KEY: "storage-secret",
      STORAGE_BUCKET: "surepath-assets",
      STORAGE_PUBLIC_BASE_URL: "https://pub-example.r2.dev",
    }),
  );
  assert.deepEqual(healthy, []);
});

test("formatEnvironmentViolations summarizes without echoing secret values", () => {
  const summary = formatEnvironmentViolations([{ field: "AUTH_SECRET", message: "required" }]);
  assert.match(summary, /AUTH_SECRET/);
  assert.match(summary, /required/);
  assert.equal(formatEnvironmentViolations([]), "environment is healthy");
});

// ---------------------------------------------------------------------------
// JSON-LD emission safety + builders
// ---------------------------------------------------------------------------

test("safeJsonLd escapes script-hostile characters", () => {
  const encoded = safeJsonLd({
    name: "</script><script>alert(1)</script>",
    amp: "A&B",
    lineSep: "\u2028",
    paraSep: "\u2029",
  });
  // The literal `</script` subsequence must never appear in the output.
  assert.equal(encoded.includes("</script>"), false);
  assert.equal(encoded.includes("</script"), false);
  // The opening `<` of every tag is escaped as \u003c.
  assert.match(encoded, /\\u003c/);
  assert.match(encoded, /\\u0026/);
  assert.match(encoded, /\\u2028/);
  assert.match(encoded, /\\u2029/);
  assert.equal(JSON.parse(encoded).name, "</script><script>alert(1)</script>");
});

test("absoluteUrl passes absolute URLs through and joins relative ones", () => {
  assert.equal(absoluteUrl("https://cdn.example.com/a.png"), "https://cdn.example.com/a.png");
  assert.equal(absoluteUrl("/logo.png"), `${siteConfig.url}/logo.png`);
});

test("organizationJsonLd references the firm and its public origin", () => {
  const org = organizationJsonLd();
  assert.equal(org["@type"], "Organization");
  assert.equal(org.url, siteConfig.url);
  assert.equal(org.logo, `${siteConfig.url}/logo.png`);
  assert.ok(org.name.length > 0);
});

test("jobPostingJsonLd maps W3C employment types and URLs the role", () => {
  const posting = jobPostingJsonLd("associate", {
    title: "Associate",
    description: "A role",
    datePosted: "2026-09-01",
    employmentType: "CONTRACT",
    identifiers: { department: "Litigation", location: "Abuja" },
  });
  assert.equal(posting["@type"], "JobPosting");
  assert.equal(posting.employmentType, "CONTRACT");
  assert.equal(posting.url, `${siteConfig.url}/careers/associate`);
  assert.equal(
    (posting.jobLocation as { name?: string } | undefined)?.name,
    "Abuja",
  );

  const fallback = jobPostingJsonLd("associate", {
    title: "Associate",
    description: "A role",
    employmentType: "WEIRD",
  });
  assert.equal(fallback.employmentType, "OTHER");
});

test("article/report/person builders canonicalize with mainEntityOfPage", () => {
  const article = articleJsonLd("slug-a", { title: "T", authorName: "A. Author" });
  assert.equal(article["@type"], "Article");
  assert.equal(article.mainEntityOfPage as string, `${siteConfig.url}/insights/slug-a`);

  const report = reportJsonLd("slug-r", { title: "T", authorName: "A. Author" });
  assert.equal(report.mainEntityOfPage as string, `${siteConfig.url}/reports/slug-r`);

  const person = personJsonLd("slug-p", { name: "P" });
  assert.equal(person.url as string, `${siteConfig.url}/our-people/slug-p`);
  assert.equal(person["@type"], "Person");
});

// ---------------------------------------------------------------------------
// Form limits + premium lead policy
// ---------------------------------------------------------------------------

test("APP_LIMITS defines sane, bounded capacities", () => {
  assert.ok(APP_LIMITS.application.fullName <= 254);
  assert.equal(APP_LIMITS.application.email, 254);
  assert.ok(APP_LIMITS.application.coverLetter > 0);
  assert.equal(APP_LIMITS.contact.message, APP_LIMITS.application.coverLetter);
});

test("premium lead limits and normalisation", () => {
  assert.equal(PREMIUM_LEAD_LIMITS.perIp.limit, 10);
  assert.equal(PREMIUM_LEAD_LIMITS.perEmail.limit, 3);
  assert.equal(PREMIUM_LEAD_LIMITS.dedupWindowMs, 24 * 60 * 60 * 1000);
  assert.equal(PREMIUM_LEAD_FIELD_LIMITS.email, APP_LIMITS.application.email);

  assert.equal(normalizeLeadEmail("  Ada@Example.NG "), "ada@example.ng");
  assert.equal(isValidLeadEmail("ada@example.ng"), true);
  assert.equal(isValidLeadEmail("not-an-email"), false);
  assert.equal(isValidLeadEmail("a".repeat(300) + "@x.ng"), false);
});

// ---------------------------------------------------------------------------
// Rate limiter primitives
// ---------------------------------------------------------------------------

test("consumeRateLimit admits within limit, then refuses with retry delay", async () => {
  const key = `rl-test-${Date.now()}`;
  const opts = { limit: 2, windowMs: 60_000 };
  assert.deepEqual(await consumeRateLimit(key, opts), { ok: true });
  assert.deepEqual(await consumeRateLimit(key, opts), { ok: true });
  const blocked = await consumeRateLimit(key, opts);
  assert.equal(blocked.ok, false);
  if (!blocked.ok) {
    assert.ok(blocked.retryAfterSeconds >= 1);
  }
});

test("consumeRateLimit resets after its window elapses", async () => {
  const key = `rl-reset-${Date.now()}`;
  const opts = { limit: 1, windowMs: 20 };
  assert.deepEqual(await consumeRateLimit(key, opts), { ok: true });
  const blocked = await consumeRateLimit(key, opts);
  assert.equal(blocked.ok, false);
  await new Promise((resolve) => setTimeout(resolve, 25));
  assert.deepEqual(await consumeRateLimit(key, opts), { ok: true });
});

test("clientIp prefers the first X-Forwarded-For hop, then x-real-ip", () => {
  assert.equal(
    clientIp(new Headers({ "x-forwarded-for": "1.2.3.4, 5.6.7.8" })),
    "1.2.3.4",
  );
  assert.equal(clientIp(new Headers({ "x-real-ip": "9.9.9.9" })), "9.9.9.9");
  assert.equal(clientIp(new Headers()), "unknown");
});

// ---------------------------------------------------------------------------
// Legal page definitions
// ---------------------------------------------------------------------------

test("legal page definitions are complete and linkable", () => {
  assert.deepEqual(Object.keys(LEGAL_PAGES), ["privacy", "terms"]);
  for (const slug of Object.keys(LEGAL_PAGES) as Array<"privacy" | "terms">) {
    const page = LEGAL_PAGES[slug];
    assert.ok(page.title.length > 0);
    assert.ok(page.description.length > 0);
    assert.ok(page.sections.length > 0);
  }
  assert.equal(legalPageHref("privacy"), "/legal/privacy");
  assert.equal(legalPageHref("terms"), "/legal/terms");
});