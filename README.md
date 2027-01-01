# Sure Path Attorneys — Public Website

Production website for the firm, comprising the public marketing site plus a
password-protected administrative CMS. Built with Next.js (App Router), React,
Prisma/PostgreSQL, Better Auth (Google OAuth + admin credentials) and
Cloudflare R2-compatible object storage.

## Tech stack

- **Next.js 16** (App Router, TypeScript, React Server Components)
- **Prisma 7** ORM against PostgreSQL (adapter-pg)
- **Better Auth** — Google OAuth + email/password for administrators
- **Tailwind CSS 4** styling
- **node:test** for automated tests (no third-party test runner)

## Getting started

```bash
npm install
npm run dev
```

Open http://localhost:3000. The admin CMS lives at `/admin`.

### Environment

Copy the reference values below into `.env.local` (never commit secrets):

```
# Database (PostgreSQL)
DATABASE_URL="postgresql://USER:PASSWORD@localhost:5432/surepath"

# Public origin (drives canonical URLs and metadata)
NEXT_PUBLIC_SITE_URL=http://localhost:3000

# Better Auth
AUTH_SECRET=                     # long random string
AUTH_URL=http://localhost:3000
AUTH_GOOGLE_ID=
AUTH_GOOGLE_SECRET=

# Object storage (Cloudflare R2 / any S3-compatible service)
STORAGE_PROVIDER=s3
STORAGE_S3_REGION=
STORAGE_S3_BUCKET=
STORAGE_S3_ENDPOINT=
STORAGE_S3_ACCESS_KEY_ID=
STORAGE_S3_SECRET_ACCESS_KEY=
STORAGE_S3_PUBLIC_BASE_URL=
```

`NEXT_PUBLIC_SITE_URL` controls the canonical origin. In production it must be
the firm's real domain; a `localhost` or `.example` origin is treated as a
local/production-smoke environment and enforcement is relaxed so local builds
do not hard-fail on production-only credentials.

## Database

```bash
npx prisma migrate dev    # create + apply migrations against the schema
npx prisma migrate deploy # apply pending migrations (production)
npx prisma generate       # regenerate the client after schema changes
npx prisma migrate status # verify schema/database are in sync
```

Seed content: `npx prisma db seed` (upserts sample/flag material as DRAFT so
nothing unpublished goes live).

## Commands

| Command              | Purpose                                              |
| -------------------- | ---------------------------------------------------- |
| `npm run dev`        | Local development server                             |
| `npm run build`      | Production build (static + type-check via Next)      |
| `npm run start`      | Serve the production build                           |
| `npm run lint`       | ESLint                                               |
| `npm run typecheck`  | TypeScript type-check (`tsc --noEmit`)               |
| `npm test`           | Full node:test suite (DB-backed + unit tests)        |
| `npm run test:unit`  | Framework-free unit tests only (no database)         |
| `npm run test:db`    | DB-backed tests (need a local PostgreSQL + DATABASE_URL) |

## Tests

Unit tests (`npm run test:unit`) cover modules that are framework-free by
design (environment validation, search query rules, JSON-LD emission, rate
limiting, form limits, analytics helpers, CSV export hardening) and run with
plain Node without a database:

```bash
npm run test:unit
```

DB-backed tests (`npm run test:db`) connect to the local database and only ever
touch rows they create themselves, asserted as deltas:

```bash
npm run test:db
```

The search integration tests connect to the local database and only ever touch
rows they create themselves.

## Continuous integration

`.github/workflows/ci.yml` runs three jobs on every push to `main` and on pull
requests:

- **check** — install, Prisma client generation, lint, typecheck, schema
  validation, migration/schema drift check, then a clean production build.
  Configurations are never weakened to make the build pass.
- **unit** — `npm run test:unit` (no database).
- **db** — disposable PostgreSQL 17 service, `prisma migrate deploy`, migration
  status check, then `npm run test:db`.

## Production deployment

### Vercel + Upstash setup

The app is a server-rendered Next.js application; deploy it as a Node.js
application, not a static export. Vercel's Next.js integration detects the
framework automatically. Use Node.js 22, the default `npm ci` install, and
`npm run build`; no custom `vercel.json` or custom server is required.

1. Import this repository into Vercel and set the project root to the repository
   root. Configure production and preview environments separately.
2. Create a managed PostgreSQL database. Set `DATABASE_URL` to its pooled
   application connection string. Use a restricted runtime role for the app.
   If migrations need a direct connection or elevated privileges, set
   `DIRECT_URL` only in the secured migration environment; Prisma CLI uses it
   for migrations while the app continues to use `DATABASE_URL`.
3. Create an Upstash Redis database and add `UPSTASH_REDIS_REST_URL` and
   `UPSTASH_REDIS_REST_TOKEN` as server-only Vercel environment variables.
   Shared Redis-backed fixed-window limits cover public forms, CV submissions,
   password-reset attempts, search, and Better Auth endpoints. Production
   requires Redis and fails closed if it is missing or unavailable.
4. Configure an S3-compatible durable object store (the project is set up for
   Cloudflare R2). Set the `STORAGE_*` values from `.env.example`. Vercel's
   function filesystem is ephemeral and must not be used for uploads.
5. Set `NEXT_PUBLIC_SITE_URL` and `AUTH_URL` to the same real HTTPS origin.
   Configure Google OAuth's authorized redirect URI as
   `https://<your-domain>/api/auth/callback/google`. For previews, use a stable
   preview origin with matching auth settings and isolated database/Redis
   resources; do not point preview deployments at production data by default.
6. Add the required authentication, database, storage, and Upstash variables to
   the Vercel Production environment before building. Add equivalent isolated
   values to Preview if preview deployments should run the full app. Never
   place secrets in `NEXT_PUBLIC_*` variables or source control. Optional
   Resend mail delivery uses `EMAIL_PROVIDER=resend`, `RESEND_API_KEY`, and
   `EMAIL_FROM`; without these settings, outbound email (including password
   reset mail) is unavailable.
7. Apply all pending Prisma migrations before routing production traffic:
   `npx prisma migrate deploy`. Run it from a secured release/CI environment
   using `DIRECT_URL` (or `DATABASE_URL` if no direct URL is needed) and a
   migration-owner role. Do not grant the runtime app role schema-creation
   privileges and do not run migrations as part of concurrent Vercel builds.
   The pending `personal_todos` migration must be included.
8. After deployment, check `https://<your-domain>/api/health`. It returns
   `503` unless the production environment, PostgreSQL, and Upstash are healthy.

The runtime environment validator reports missing field names, never secret
values. `DIRECT_URL` is only used by Prisma CLI; it is not used by the running
application. Keep Vercel Production and Preview scopes distinct, and rotate any
credentials from their provider dashboards if they are ever exposed.

### Search engine indexing

- **Canonical origin**: set `NEXT_PUBLIC_SITE_URL` (and `AUTH_URL`) to the real
  public HTTPS origin (e.g. `https://www.surepathattorneys.ng`). Canonical tags,
  hreflang, Open Graph URLs, JSON-LD and `/sitemap.xml` are all built from it; on
  Vercel previews it falls back to `VERCEL_PROJECT_PRODUCTION_URL`.
- **Locale URLs and redirects**: every public URL is locale-prefixed (`/en`,
  `/zh`, `/fr`). Unprefixed URLs redirect permanently (`308`) to the default
  locale (`/` -> `/en`), and `/sitemap.xml` is dynamic (`force-dynamic`) so newly
  published CMS content appears immediately with real `lastModified` dates.
- **robots.txt**: `/robots.txt` allows all crawlers except `/admin` and
  `/api/admin`. Utility pages (`/search`, `/legal/*`, newsletter
  confirm/unsubscribe) intentionally stay `noindex, follow` and crawlable so
  engines can read their `noindex` tags.
- **Ownership verification meta tags**: set `GOOGLE_SITE_VERIFICATION`,
  `BING_SITE_VERIFICATION` (`msvalidate.01`), `BAIDU_SITE_VERIFICATION` and/or
  `YANDEX_SITE_VERIFICATION` in the production environment (see `.env.example`).
- **Sitemap submission checklist** (operator steps after deploying):
  1. Deploy and confirm `https://<your-domain>/robots.txt` and
     `https://<your-domain>/sitemap.xml` return `200` publicly, and that
     `https://<your-domain>/c753359189cf48ffa76a1b25442dc921.txt` serves the
     IndexNow key file (`public/<key>.txt`) with `200` (not a redirect).
  2. Verify the domain property in **Google Search Console** and **Bing Webmaster
     Tools**, and submit `https://<your-domain>/sitemap.xml` in each. Bing also
     powers DuckDuckGo, Yahoo and other downstream indexes.
  3. For **Yandex Webmaster**, **Baidu Search Resource Platform** and **Naver
     Search Advisor**, add and verify the site (use the meta-tag env vars above
     or each console's HTML-file/DNS method), submit the same `/sitemap.xml`,
     and enable IndexNow in Bing/Yandex/Naver/Seznam tooling. Baidu crawling
     from mainland China is substantially limited without an ICP filing and
     reachable hosting; expect slow or partial Baidu indexing otherwise.
  4. For **Yahoo**, **DuckDuckGo**, **AOL** and **Ask**, ensure Bing indexing is
     clean (no separate submission is required).
- **IndexNow (Bing, Yandex, Naver, Seznam)**:
  - CMS create/update/publish/unpublish/delete actions for insights, reports,
    careers, team and practice areas automatically submit affected locale URLs
    to `https://api.indexnow.org/indexnow` in the background via Next `after()`.
  - Submissions only run for non-local, non-reserved origins and never throw;
    local development and unit tests never send IndexNow requests.
  - The public key in `src/lib/seo/indexnow.ts` must always match the contents of
    `public/c753359189cf48ffa76a1b25442dc921.txt` (guarded by unit tests).
- **Google note**: Google does not support IndexNow. It discovers new and updated
  URLs through `/sitemap.xml`, internal links, hreflang and Search Console.
  Sitemap `lastmod` values reflect real content `updatedAt` timestamps rather
  than build time so search engines can trust them.
- **Post-launch spot checks**:
  - `curl -I https://<your-domain>/` -> `308` to `/en`
  - `curl https://<your-domain>/robots.txt`
  - `curl https://<your-domain>/sitemap.xml` (check `/en`, `/zh`, `/fr` `<loc>` entries)
  - View source on `/en/about` and `/zh/insights/<slug>`: self-referencing
    canonical, `hreflang` links including `x-default`, single brand suffix in
    `<title>`, and valid JSON-LD.

## Security hardening

- **Content Security Policy** applied per-route in `src/proxy.ts`: a strict,
  nonce-based policy for the public site, a relaxed policy for `/admin`, and
  base defense headers for `/api`. Legacy utilities fall back to documented
  relaxed directives only when strict CSP breaks a legitimate path.
- Defense headers (`X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`,
  `Referrer-Policy`, `Permissions-Policy`) are set in `next.config.ts`.
- Form submissions (contact, job applications, premium report downloads) are
  rate-limited and field-bounded server-side; premium leads are deduplicated
  per email.
- Environment configuration is validated at runtime (see `/api/health`);
  violation messages never echo secret values.
- All JSON-LD is emitted through an HTML-safe serializer so user content can
  never break out of a `<script>` tag.

## Legal pages

`/legal/privacy` and `/legal/terms` render from `src/lib/legal/definitions.ts`.
They intentionally contain a clear "being prepared" notice rather than
fabricated policy copy, and are excluded from search indexing until the firm's
full statements are approved and published.