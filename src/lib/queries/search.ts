import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import {
  effectiveSearchPage,
  SEARCH_PAGE_SIZE,
} from "@/lib/search/validate";

/**
 * Public site search (Phase 17) — PostgreSQL Full-Text Search query layer.
 *
 * This module owns all search SQL for the public site: matching, ranking,
 * cross-content-type union, publication restrictions and pagination all happen
 * inside PostgreSQL. The React page never sorts, ranks or paginates in JS, and
 * never inspects a single table itself.
 *
 * ## Searchable content
 *
 *   Articles        /insights/:slug        (PUBLISHED)
 *   MonthlyReports  /reports/:slug         (PUBLISHED)
 *   PracticeAreas   /practice-areas/:slug  (PUBLISHED)
 *   Jobs            /careers/:slug         (PUBLISHED — JobStatus enum)
 *   TeamMembers     /our-people/:slug      (PUBLISHED)
 *
 * Categories and Tags never appear as independent result types, but a published
 * article whose category, tag or author name matches the query is surfaced via
 * the relational branch (see below).
 *
 * ## Publication safety
 *
 * Every branch applies its status filter inside the SQL, using the exact enum
 * value the public loaders use (`PublishStatus.PUBLISHED` /
 * `JobStatus.PUBLISHED`). Unpublished rows are never fetched and filtered in
 * JS, and no sensitive table (enquiries, subscribers, applications, download
 * leads, media, audit, users/sessions/accounts, invitations, credentials, site
 * settings) is ever referenced by the search SQL. Premium report results only
 * carry the public editorial record and link to /reports/:slug — never a PDF
 * URL, object key or download lead.
 *
 * ## Ranking
 *
 * Each content type is a weighted tsvector document:
 *
 *   Article       A: title        B: excerpt      C: body
 *   MonthlyReport A: title+issueLabel  B: summary  C: body
 *   PracticeArea  A: name         B: summary      C: description/services/approach
 *   Job           A: title        B: department/location/type/summary  C: description
 *   TeamMember    A: name         B: title+position  C: shortBio
 *
 * `ts_rank(..., 16)` divides by (1 + log(unique lexemes)), which mitigates long
 * documents (article bodies, job descriptions) dominating short ones
 * (practice-area summaries, bios). The default ts_rank word weights
 * (A=1.0, B=0.4, C=0.2, D=0.1) are applied by PostgreSQL and deliberately kept
 * unmodified (no magic numbers). No cross-type editorial multiplier is used for
 * v1: with identical weighting semantics and length normalization across the
 * five types, raw ranks are comparable, and cross-type ordering is fully
 * deterministic via the ORDER BY below.
 *
 * ## Relational (category/tag/author) matching
 *
 * Relational text lives in separate taxonomy tables, so it is NOT folded into
 * the per-row GIN expression. Instead `rel_matches` resolves published article
 * IDs whose category/tag/author name matches the tsquery; `article_rel` then
 * adds those articles with a small, fixed relevance contribution (0.01) so a
 * purely relational match sits just below genuine text matches but still gets
 * surfaced. Articles that also text-match appear naturally in `article_text`
 * with their real rank (the two branches are mutually exclusive).
 *
 * ## Cross-type union & pagination
 *
 * The five branches (plus the relational article branch) produce one common
 * shape (kind, id, slug, title, url, published_at, summary, rank), combined
 * with UNION ALL, counted and ordered entirely in SQL, and paged with
 * LIMIT/OFFSET. The database decides which rows are on page 1, 2, etc.
 */

export type SearchResultKind =
  | "article"
  | "report"
  | "practice-area"
  | "job"
  | "team-member";

export type SearchResult = {
  kind: SearchResultKind;
  title: string;
  url: string;
  summary: string | null;
  publishedAt: Date | null;
  rank: number;
};

export type SearchPage = {
  /** The normalized query that produced this page. */
  query: string;
  /** The effective page actually served (clamped into range). */
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  results: SearchResult[];
};

/** Row shape returned by the raw SQL (internal — ids are never exposed). */
type SearchRow = {
  kind: SearchResultKind;
  id: string;
  slug: string;
  title: string;
  url: string;
  published_at: Date | null;
  summary: string;
  rank: number;
};

/**
 * The searchable weighted tsvector for each content type. These expressions are
 * mirrored verbatim by the GIN expression indexes in
 * prisma/migrations/*_add_site_search_indexes/migration.sql so the planner can
 * use them for the `@@` match.
 *
 * Two little IMMUTABLE helpers are used because PostgreSQL refuses STABLE casts
 * in index expressions: `surepath_array_join(text[], text)` for the
 * practice_areas.services array and `surepath_enum_text(anyenum)` for
 * jobs.type. They are defined by that same migration and both query and index
 * use the identical spelling.
 */
const ARTICLE_VECTOR = `setweight(to_tsvector('english', a."title"), 'A') || setweight(to_tsvector('english', a."excerpt"), 'B') || setweight(to_tsvector('english', a."body"), 'C')`;
const REPORT_VECTOR = `setweight(to_tsvector('english', r."title"), 'A') || setweight(to_tsvector('english', r."issueLabel"), 'A') || setweight(to_tsvector('english', r."summary"), 'B') || setweight(to_tsvector('english', r."body"), 'C')`;
const PRACTICE_AREA_VECTOR = `setweight(to_tsvector('english', p."name"), 'A') || setweight(to_tsvector('english', p."summary"), 'B') || setweight(to_tsvector('english', p."description" || ' ' || surepath_array_join(p."services", ' ') || ' ' || p."approach"), 'C')`;
const JOB_VECTOR = `setweight(to_tsvector('english', j."title"), 'A') || setweight(to_tsvector('english', coalesce(j."department", '') || ' ' || coalesce(j."location", '') || ' ' || surepath_enum_text(j."type") || ' ' || j."summary"), 'B') || setweight(to_tsvector('english', j."description"), 'C')`;
const TEAM_VECTOR = `setweight(to_tsvector('english', m."name"), 'A') || setweight(to_tsvector('english', m."title" || ' ' || m."position"), 'B') || setweight(to_tsvector('english', m."shortBio"), 'C')`;

/**
 * Small fixed relevance contribution for a published article that matched only
 * via its category/tag/author name. Deliberately modest: real text matches
 * (weights B/C at ~0.4/~0.2 normalized by length) should outrank it, while
 * relational-only hits still appear and remain deterministic.
 */
const RELATIONAL_BOOST = 0.01;

/**
 * Builds the WITH block that produces `all_results` — the UNION ALL of the five
 * content-type branches plus the relational article branch. `q.tsquery` is the
 * single parameterized websearch_to_tsquery; no user input ever reaches the SQL
 * as raw text.
 */
function searchCte(query: string): Prisma.Sql {
  return Prisma.sql`
WITH q AS (
  SELECT websearch_to_tsquery('english', ${query}) AS tsquery
),
rel_matches AS (
  SELECT a."id" AS article_id
  FROM articles a
  CROSS JOIN q
  JOIN categories c ON c."id" = a."categoryId"
  WHERE a."status" = 'PUBLISHED'
    AND to_tsvector('english', c."name") @@ q.tsquery
  UNION
  SELECT a."id"
  FROM articles a
  CROSS JOIN q
  JOIN "_ArticleToTag" jt ON jt."A" = a."id"
  JOIN tags t ON t."id" = jt."B"
  WHERE a."status" = 'PUBLISHED'
    AND to_tsvector('english', t."name") @@ q.tsquery
  UNION
  SELECT a."id"
  FROM articles a
  CROSS JOIN q
  JOIN team_members m ON m."id" = a."authorId"
  WHERE a."status" = 'PUBLISHED'
    AND to_tsvector('english', m."name") @@ q.tsquery
),
article_text AS (
  SELECT
    'article' AS kind,
    a."id",
    a."slug",
    a."title",
    '/insights/' || a."slug" AS url,
    a."publishedAt" AS published_at,
    a."excerpt" AS summary,
    ts_rank(${Prisma.raw(ARTICLE_VECTOR)}, q.tsquery, 16)::double precision AS rank
  FROM articles a
  CROSS JOIN q
  WHERE a."status" = 'PUBLISHED'
    AND ${Prisma.raw(ARTICLE_VECTOR)} @@ q.tsquery
),
article_rel AS (
  SELECT
    'article' AS kind,
    a."id",
    a."slug",
    a."title",
    '/insights/' || a."slug" AS url,
    a."publishedAt" AS published_at,
    a."excerpt" AS summary,
    ${Prisma.raw(String(RELATIONAL_BOOST))}::double precision AS rank
  FROM articles a
  WHERE a."status" = 'PUBLISHED'
    AND a."id" IN (SELECT article_id FROM rel_matches)
    AND NOT (${Prisma.raw(ARTICLE_VECTOR)} @@ (SELECT tsquery FROM q))
),
report_rows AS (
  SELECT
    'report' AS kind,
    r."id",
    r."slug",
    r."title",
    '/reports/' || r."slug" AS url,
    r."publishedAt" AS published_at,
    r."summary",
    ts_rank(${Prisma.raw(REPORT_VECTOR)}, q.tsquery, 16)::double precision AS rank
  FROM monthly_reports r
  CROSS JOIN q
  WHERE r."status" = 'PUBLISHED'
    AND ${Prisma.raw(REPORT_VECTOR)} @@ q.tsquery
),
practice_area_rows AS (
  SELECT
    'practice-area' AS kind,
    p."id",
    p."slug",
    p."name" AS title,
    '/practice-areas/' || p."slug" AS url,
    NULL::timestamp AS published_at,
    p."summary",
    ts_rank(${Prisma.raw(PRACTICE_AREA_VECTOR)}, q.tsquery, 16)::double precision AS rank
  FROM practice_areas p
  CROSS JOIN q
  WHERE p."status" = 'PUBLISHED'
    AND ${Prisma.raw(PRACTICE_AREA_VECTOR)} @@ q.tsquery
),
job_rows AS (
  SELECT
    'job' AS kind,
    j."id",
    j."slug",
    j."title",
    '/careers/' || j."slug" AS url,
    j."publishedAt" AS published_at,
    j."summary",
    ts_rank(${Prisma.raw(JOB_VECTOR)}, q.tsquery, 16)::double precision AS rank
  FROM jobs j
  CROSS JOIN q
  WHERE j."status" = 'PUBLISHED'
    AND ${Prisma.raw(JOB_VECTOR)} @@ q.tsquery
),
team_rows AS (
  SELECT
    'team-member' AS kind,
    m."id",
    m."slug",
    m."name" AS title,
    '/our-people/' || m."slug" AS url,
    NULL::timestamp AS published_at,
    m."shortBio" AS summary,
    ts_rank(${Prisma.raw(TEAM_VECTOR)}, q.tsquery, 16)::double precision AS rank
  FROM team_members m
  CROSS JOIN q
  WHERE m."status" = 'PUBLISHED'
    AND ${Prisma.raw(TEAM_VECTOR)} @@ q.tsquery
),
all_results AS (
  SELECT * FROM article_text
  UNION ALL SELECT * FROM article_rel
  UNION ALL SELECT * FROM report_rows
  UNION ALL SELECT * FROM practice_area_rows
  UNION ALL SELECT * FROM job_rows
  UNION ALL SELECT * FROM team_rows
)`;
}

/** Total matching published records across all content types. */
async function countResults(query: string): Promise<number> {
  const rows = await db.$queryRaw<{ total: number }[]>`
    ${searchCte(query)}
    SELECT count(*)::integer AS total FROM all_results;
  `;
  return rows[0]?.total ?? 0;
}

/** One page of globally-ranked results. */
async function fetchPage(query: string, page: number): Promise<SearchRow[]> {
  const offset = (page - 1) * SEARCH_PAGE_SIZE;
  return db.$queryRaw<SearchRow[]>`
    ${searchCte(query)}
    SELECT r.kind, r."id", r."slug", r."title", r.url, r.published_at, r."summary", r.rank
    FROM all_results r
    ORDER BY
      r.rank DESC,
      r.published_at DESC NULLS LAST,
      r.kind ASC,
      r."id" ASC
    LIMIT ${SEARCH_PAGE_SIZE} OFFSET ${offset};
  `;
}

/**
 * Search published public content across all types.
 *
 * @param query A trimmed, normalized query string (see validate.ts). The
 *   caller must have already validated it; unvalidated input is not expected
 *   here and behaves as an ordinary FTS query defensively.
 * @param page 1-based page number (invalid values are clamped to page 1).
 */
export async function searchPublishedContent(
  query: string,
  page: number,
): Promise<SearchPage> {
  const requested = Number.isFinite(page) && page >= 1 ? Math.floor(page) : 1;
  const total = await countResults(query);
  const totalPages = Math.ceil(total / SEARCH_PAGE_SIZE);
  const effective = effectiveSearchPage(requested, totalPages);

  if (total === 0) {
    return {
      query,
      page: 1,
      pageSize: SEARCH_PAGE_SIZE,
      total: 0,
      totalPages: 0,
      results: [],
    };
  }

  const rows = await fetchPage(query, effective);
  return {
    query,
    page: effective,
    pageSize: SEARCH_PAGE_SIZE,
    total,
    totalPages,
    results: rows.map(toPublicResult),
  };
}

/** Strip internal columns (id, slug) — only the public editorial shape leaves. */
function toPublicResult(row: SearchRow): SearchResult {
  return {
    kind: row.kind,
    title: row.title,
    url: row.url,
    summary: row.summary,
    publishedAt: row.published_at,
    rank: row.rank,
  };
}