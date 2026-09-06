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

- Node.js 22, PostgreSQL, and the build output from `npm run build`.
- Apply pending migrations with `npx prisma migrate deploy` before starting.
- Object storage must be an S3-compatible provider (R2); the local-disk
  fallback is refused in production.
- Email requires a configured provider (Resend); outbound mail is disabled
  otherwise.
- Runtime environment is validated on boot (`/api/health`); production rejects
  placeholder origins and missing secret configuration.
- Single-instance assumption: database-backed sessions are multi-instance safe,
  but request rate limiting is a per-process in-memory limiter (limits are
  enforced per instance).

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