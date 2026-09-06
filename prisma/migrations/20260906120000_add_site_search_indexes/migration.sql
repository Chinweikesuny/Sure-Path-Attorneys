-- Phase 17 — public site search (PostgreSQL full-text search) GIN indexes.
--
-- Additive migration: expression GIN indexes only. No generated columns, no
-- triggers, no denormalised search tables, no schema/model changes. Each index
-- expression is the exact weighted tsvector that src/lib/queries/search.ts
-- builds at query time, so the planner can serve the `@@` match from the index
-- once content volume makes that cheaper than a bitmap/btree scan.
--
-- Weighting (A > B > C) matches the ranking documented in the search module:
--   Article       A: title                B: excerpt       C: body
--   MonthlyReport A: title + issueLabel   B: summary       C: body
--   PracticeArea  A: name                 B: summary       C: description/services/approach
--   Job           A: title                B: department/location/type/summary  C: description
--   TeamMember    A: name                 B: title + position                  C: shortBio
--
-- Categories and Tags are tiny taxonomy tables (matched at query time against a
-- handful of name rows) and are deliberately left unindexed.
--
-- Two tiny IMMUTABLE helpers are required because expression-index functions
-- must be IMMUTABLE, but PostgreSQL marks two casts we need as STABLE because
-- of their I/O underpinnings:
--   * text[] -> text  (e.g. practice_areas.services)  built on array_to_string
--   * enum   -> text  (e.g. jobs.type)                built on enum output
-- Both helpers are deterministic for the concrete column types in this schema
-- (text[] with ' ' separator, JobType/PublishStatus enums), so declaring them
-- IMMUTABLE is safe. They are mirrored in src/lib/queries/search.ts so the
-- query-time expression matches the index expression structurally.

CREATE FUNCTION surepath_array_join(arr text[], sep text)
RETURNS text
LANGUAGE sql
IMMUTABLE
STRICT
PARALLEL SAFE
RETURN array_to_string(arr, sep);

CREATE FUNCTION surepath_enum_text(val anyenum)
RETURNS text
LANGUAGE sql
IMMUTABLE
STRICT
PARALLEL SAFE
AS $$ SELECT val::text $$;

CREATE INDEX "articles_search_gin"
  ON "articles" USING GIN (
    (setweight(to_tsvector('english', "title"), 'A')
     || setweight(to_tsvector('english', "excerpt"), 'B')
     || setweight(to_tsvector('english', "body"), 'C'))
  );

CREATE INDEX "monthly_reports_search_gin"
  ON "monthly_reports" USING GIN (
    (setweight(to_tsvector('english', "title"), 'A')
     || setweight(to_tsvector('english', "issueLabel"), 'A')
     || setweight(to_tsvector('english', "summary"), 'B')
     || setweight(to_tsvector('english', "body"), 'C'))
  );

CREATE INDEX "practice_areas_search_gin"
  ON "practice_areas" USING GIN (
    (setweight(to_tsvector('english', "name"), 'A')
     || setweight(to_tsvector('english', "summary"), 'B')
     || setweight(to_tsvector('english',
          "description" || ' ' || surepath_array_join("services", ' ') || ' ' || "approach"), 'C'))
  );

CREATE INDEX "jobs_search_gin"
  ON "jobs" USING GIN (
    (setweight(to_tsvector('english', "title"), 'A')
     || setweight(to_tsvector('english',
          coalesce("department", '') || ' ' || coalesce("location", '') || ' ' || surepath_enum_text("type") || ' ' || "summary"), 'B')
     || setweight(to_tsvector('english', "description"), 'C'))
  );

CREATE INDEX "team_members_search_gin"
  ON "team_members" USING GIN (
    (setweight(to_tsvector('english', "name"), 'A')
     || setweight(to_tsvector('english', "title" || ' ' || "position"), 'B')
     || setweight(to_tsvector('english', "shortBio"), 'C'))
  );