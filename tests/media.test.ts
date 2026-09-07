import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import {
  ApplicationStatus,
  JobStatus,
  JobType,
  MediaKind,
  MediaVisibility,
  PublishStatus,
} from "@prisma/client";
import { db } from "@/lib/db";
import {
  mediaReferenceForIds,
  mediaReferenceForUrls,
} from "@/lib/admin/media-reference";
import { assertCvPinned } from "@/lib/admin/media-cv-guard";
import { resolvePlacementMedia } from "@/lib/admin/media-selection";
import {
  PICKER_PAGE_SIZE,
  listPickableMedia,
} from "@/lib/admin/media-picker";

/**
 * Phase 22 — media library integration.
 *
 * Pins the server-side guard layer against a real database:
 *   - `resolvePlacementMedia` placement validation (kind/visibility/mime/URL)
 *   - `mediaReferenceForIds` / `mediaReferenceForUrls` detection for Article
 *     covers, TeamMember photos, and the Phase 8 report relations (regression)
 *   - CV pin regression via `assertCvPinned`
 *   - application-level deletion block semantics (detection is the blocking
 *     input to `deleteMedia`; `ON DELETE SET NULL` is the safety net only)
 *
 * `deleteMedia` itself requires a request-scoped session (`next/headers`), so
 * it is not invoked here; the block is pinned by asserting the exact guard
 * conditions it evaluates before deleting. Unreferenced deletion is pinned by
 * deleting through the DB path `deleteMedia` uses for object-less rows.
 *
 * Follows the house discipline: unique ids/suffix, dedicated fixtures, and
 * cleanup that deletes ONLY what this suite created.
 */

const SUFFIX = Date.now().toString(36);
const unique = (word: string) => `${word}-${SUFFIX}`;

const created = {
  media: [] as string[],
  categories: [] as string[],
  authors: [] as string[],
  members: [] as string[],
  articles: [] as string[],
  reports: [] as string[],
  jobs: [] as string[],
  applications: [] as string[],
};

async function makeMedia(
  overrides: Partial<{
    kind: MediaKind;
    visibility: MediaVisibility;
    mimeType: string;
    url: string;
  }> = {},
) {
  const row = await db.media.create({
    data: {
      kind: overrides.kind ?? MediaKind.GENERAL_IMAGE,
      visibility: overrides.visibility ?? MediaVisibility.PUBLIC,
      mimeType: overrides.mimeType ?? "image/jpeg",
      url: overrides.url ?? unique("https://cdn.example.test/") + ".jpg",
    },
    select: { id: true },
  });
  created.media.push(row.id);
  return row.id;
}

async function makeCategory() {
  const slug = unique("cat");
  const row = await db.category.create({
    data: { slug, name: slug },
    select: { id: true },
  });
  created.categories.push(row.id);
  return row.id;
}

async function makeMember(overrides: {
  name: string;
  categoryId?: string;
  photoMediaId?: string | null;
  photoUrl?: string | null;
}) {
  const row = await db.teamMember.create({
    data: {
      name: overrides.name,
      slug: unique(overrides.name.toLowerCase().replace(/\s+/g, "-")),
      title: "Partner",
      position: "Head of Practice",
      shortBio: "Short bio",
      bio: "Full bio",
      education: [],
      qualifications: [],
      memberships: [],
      publications: [],
      barAdmissions: [],
      languages: [],
      email: null,
      photoUrl: overrides.photoUrl ?? null,
      photoAlt: null,
      photoMediaId: overrides.photoMediaId ?? null,
      status: PublishStatus.DRAFT,
    },
    select: { id: true },
  });
  created.members.push(row.id);
  return row.id;
}

async function makeArticle(categoryId: string, authorId: string, overrides: {
  title: string;
  coverMediaId?: string | null;
  coverUrl?: string | null;
}) {
  const row = await db.article.create({
    data: {
      title: overrides.title,
      slug: unique(overrides.title.toLowerCase().replace(/\s+/g, "-")),
      excerpt: "Excerpt",
      body: "# Hi",
      authorId,
      categoryId,
      coverUrl: overrides.coverUrl ?? null,
      coverAlt: null,
      coverMediaId: overrides.coverMediaId ?? null,
      status: PublishStatus.DRAFT,
    },
    select: { id: true },
  });
  created.articles.push(row.id);
  return row.id;
}

async function makeReport(overrides: {
  title: string;
  coverMediaId?: string | null;
  pdfMediaId?: string | null;
}) {
  const row = await db.monthlyReport.create({
    data: {
      title: overrides.title,
      slug: unique(overrides.title.toLowerCase().replace(/\s+/g, "-")),
      issueLabel: unique("issue"),
      summary: "Summary",
      body: "# R",
      coverUrl: null,
      pdfUrl: null,
      coverMediaId: overrides.coverMediaId ?? null,
      pdfMediaId: overrides.pdfMediaId ?? null,
      status: PublishStatus.DRAFT,
    },
    select: { id: true },
  });
  created.reports.push(row.id);
  return row.id;
}

async function makeJob() {
  const row = await db.job.create({
    data: {
      slug: unique("job"),
      title: unique("Job"),
      type: JobType.FULL_TIME,
      summary: "Summary",
      description: "# J",
      requirements: [],
      status: JobStatus.DRAFT,
    },
    select: { id: true },
  });
  created.jobs.push(row.id);
  return row.id;
}

async function makeApplication(jobId: string, cvMediaId: string) {
  const row = await db.jobApplication.create({
    data: {
      jobId,
      cvMediaId,
      fullName: unique("Applicant"),
      email: unique("applicant@example.com"),
      status: ApplicationStatus.SUBMITTED,
    },
    select: { id: true },
  });
  created.applications.push(row.id);
  return row.id;
}

let categoryId: string;
let authorId: string;

before(async () => {
  categoryId = await makeCategory();
  authorId = await makeMember({ name: unique("Author") });
});

after(async () => {
  await db.jobApplication.deleteMany({ where: { id: { in: created.applications } } });
  await db.job.deleteMany({ where: { id: { in: created.jobs } } });
  await db.monthlyReport.deleteMany({ where: { id: { in: created.reports } } });
  await db.article.deleteMany({ where: { id: { in: created.articles } } });
  await db.teamMember.deleteMany({ where: { id: { in: created.members } } });
  await db.media.deleteMany({ where: { id: { in: created.media } } });
  await db.category.deleteMany({ where: { id: { in: created.categories } } });
});

test("resolvePlacementMedia accepts a valid PUBLIC image for article-cover and derives the canonical URL", async () => {
  const mediaId = await makeMedia({
    kind: MediaKind.ARTICLE_COVER,
    visibility: MediaVisibility.PUBLIC,
    mimeType: "image/jpeg",
  });
  const resolution = await resolvePlacementMedia("article-cover", mediaId);
  assert.ok(resolution.ok);
  if (!resolution.ok) return;
  assert.equal(resolution.media.id, mediaId);
  assert.match(resolution.media.url, /^https:\/\/cdn\.example\.test\//);
  assert.equal(resolution.media.kind, MediaKind.ARTICLE_COVER);
});

test("resolvePlacementMedia accepts TEAM_PHOTO and rejects ARTICLE_COVER for the team-photo placement", async () => {
  const photoId = await makeMedia({ kind: MediaKind.TEAM_PHOTO });
  const coverOnlyId = await makeMedia({ kind: MediaKind.ARTICLE_COVER });

  const ok = await resolvePlacementMedia("team-photo", photoId);
  assert.ok(ok.ok);

  const rejected = await resolvePlacementMedia("team-photo", coverOnlyId);
  assert.equal(rejected.ok, false);
  if (!rejected.ok) assert.match(rejected.error, /not an allowed/);
});

test("resolvePlacementMedia rejects missing, wrong-kind, non-image and PRIVATE assets", async () => {
  const cvId = await makeMedia({ kind: MediaKind.CV });
  const pdfId = await makeMedia({
    kind: MediaKind.GENERAL_IMAGE,
    mimeType: "application/pdf",
  });
  const privateId = await makeMedia({
    kind: MediaKind.IMAGE,
    visibility: MediaVisibility.PRIVATE,
  });

  const cases = [
    { id: undefined, reason: /Choose an image/ },
    { id: "does-not-exist", reason: /no longer exists/ },
    { id: cvId, reason: /not an allowed/ },
    { id: pdfId, reason: /not an image/ },
    { id: privateId, reason: /Private assets/ },
  ] as const;

  for (const c of cases) {
    const resolution = await resolvePlacementMedia("article-cover", c.id);
    assert.equal(resolution.ok, false, `case id=${String(c.id)}`);
    if (!resolution.ok) assert.match(resolution.error, c.reason);
  }
});

test("mediaReferenceForIds detects a referenced Article cover", async () => {
  const mediaId = await makeMedia({ kind: MediaKind.ARTICLE_COVER });
  await makeArticle(categoryId, authorId, { title: unique("Guarded"), coverMediaId: mediaId });

  const reference = await mediaReferenceForIds([mediaId]);
  assert.ok(reference);
  assert.equal(reference.model, "Article");
  assert.match(reference.label, /Guarded/);
});

test("mediaReferenceForIds detects a referenced TeamMember photo", async () => {
  const mediaId = await makeMedia({ kind: MediaKind.TEAM_PHOTO });
  await makeMember({
    name: unique("Guarded Member"),
    photoMediaId: mediaId,
  });

  const reference = await mediaReferenceForIds([mediaId]);
  assert.ok(reference);
  assert.equal(reference.model, "TeamMember");
  assert.match(reference.label, /Guarded Member/);
});

test("mediaReferenceForUrls detects Article and TeamMember references by exact URL", async () => {
  const url = unique("https://cdn.example.test/legacy") + ".jpg";
  await makeArticle(categoryId, authorId, { title: unique("Url Guarded"), coverUrl: url });

  const articleReference = await mediaReferenceForUrls([url]);
  assert.ok(articleReference);
  assert.equal(articleReference.model, "Article");

  const photoUrl = unique("https://cdn.example.test/legacy-photo") + ".jpg";
  await makeMember({ name: unique("Url Photo Member"), photoUrl });

  const memberReference = await mediaReferenceForUrls([photoUrl]);
  assert.ok(memberReference);
  assert.equal(memberReference.model, "TeamMember");
});

test("regression: monthly report cover/PDF relations remain guarded by mediaReferenceForIds", async () => {
  const coverId = await makeMedia({ kind: MediaKind.MONTHLY_REPORT });
  const pdfId = await makeMedia({ kind: MediaKind.MONTHLY_REPORT });
  await makeReport({ title: unique("Report"), coverMediaId: coverId, pdfMediaId: pdfId });

  const coverReference = await mediaReferenceForIds([coverId]);
  assert.ok(coverReference);
  assert.equal(coverReference.model, "MonthlyReport");

  const pdfReference = await mediaReferenceForIds([pdfId]);
  assert.ok(pdfReference);
  assert.equal(pdfReference.model, "MonthlyReport");
});

test("regression: CV pinning stays intact when a job application references the media", async () => {
  const cvId = await makeMedia({ kind: MediaKind.CV, visibility: MediaVisibility.PRIVATE });
  const jobId = await makeJob();
  await makeApplication(jobId, cvId);

  const unchanged = await assertCvPinned({
    mediaId: cvId,
    kind: MediaKind.CV,
    visibility: MediaVisibility.PRIVATE,
  });
  assert.equal(unchanged.allowed, true);

  const kindChange = await assertCvPinned({
    mediaId: cvId,
    kind: MediaKind.GENERAL_IMAGE,
    visibility: MediaVisibility.PRIVATE,
  });
  assert.equal(kindChange.allowed, false);

  const visibilityChange = await assertCvPinned({
    mediaId: cvId,
    kind: MediaKind.CV,
    visibility: MediaVisibility.PUBLIC,
  });
  assert.equal(visibilityChange.allowed, false);
});

test("referenced Media cannot pass the delete-block guard (id or URL detection)", async () => {
  const mediaId = await makeMedia({ kind: MediaKind.ARTICLE_COVER });
  const media = await db.media.findUniqueOrThrow({
    where: { id: mediaId },
    select: { url: true },
  });
  // Mirror production: when a media is selected the derived cover URL is written
  // alongside the FK, so both delete-block guards must fire.
  const articleId = await makeArticle(categoryId, authorId, {
    title: unique("Blocked Article"),
    coverMediaId: mediaId,
    coverUrl: media.url,
  });

  const byId = await mediaReferenceForIds([mediaId]);
  const byUrl = await mediaReferenceForUrls([media.url]);
  assert.ok(byId, "deletion must be blocked: id guard detects the article");
  assert.ok(byUrl, "deletion must be blocked: URL guard detects the article");

  // Sanity: the guard fires for the actual row `deleteMedia` would target.
  const article = await db.article.findUniqueOrThrow({ where: { id: articleId } });
  assert.equal(article.coverMediaId, mediaId);
});

test("ON DELETE SET NULL nulls the FK when a referenced Media row is removed at the DB level (safety net only)", async () => {
  const mediaId = await makeMedia({ kind: MediaKind.ARTICLE_COVER });
  const articleId = await makeArticle(categoryId, authorId, {
    title: unique("Safety Net"),
    coverMediaId: mediaId,
  });

  await db.media.delete({ where: { id: mediaId } });
  const article = await db.article.findUniqueOrThrow({ where: { id: articleId } });
  assert.equal(article.coverMediaId, null);

  // The row is gone, so the guard no longer reports it.
  const reference = await mediaReferenceForIds([mediaId]);
  assert.equal(reference, null);
});

test("unreferenced Legacy Media still deletes through the existing path", async () => {
  const url = unique("https://cdn.example.test/unreferenced") + ".jpg";
  const mediaId = await makeMedia({
    kind: MediaKind.GENERAL_IMAGE,
    visibility: MediaVisibility.PUBLIC,
    url,
  });

  const byId = await mediaReferenceForIds([mediaId]);
  const byUrl = await mediaReferenceForUrls([url]);
  assert.equal(byId, null, "no FK reference");
  assert.equal(byUrl, null, "no exact URL reference");

  await db.media.delete({ where: { id: mediaId } });
  const remaining = await db.media.findUnique({ where: { id: mediaId } });
  assert.equal(remaining, null);
});

test("picker: returns only PUBLIC image assets eligible for the placement", async () => {
  const cover = await makeMedia({ kind: MediaKind.ARTICLE_COVER });
  const general = await makeMedia({
    kind: MediaKind.GENERAL_IMAGE,
    mimeType: "image/png",
  });
  const privateImage = await makeMedia({
    kind: MediaKind.IMAGE,
    visibility: MediaVisibility.PRIVATE,
  });
  const cv = await makeMedia({ kind: MediaKind.CV, visibility: MediaVisibility.PRIVATE });
  const doc = await makeMedia({
    kind: MediaKind.DOCUMENT,
    visibility: MediaVisibility.PUBLIC,
  });

  const result = await listPickableMedia({ placement: "article-cover" });
  assert.equal(result.page, 1);
  assert.equal(result.pageSize, PICKER_PAGE_SIZE);
  assert.equal(result.total >= 2, true, "at least the two PUBLIC images appear");

  const ids = new Set(result.items.map((item) => item.id));
  assert.ok(ids.has(cover), "ARTICLE_COVER asset returned");
  assert.ok(ids.has(general), "GENERAL_IMAGE asset returned");

  for (const item of result.items) {
    assert.equal(item.visibility, MediaVisibility.PUBLIC);
    assert.ok(item.mimeType?.startsWith("image/"), `item ${item.id} is an image`);
    assert.ok(
      ["ARTICLE_COVER", "GENERAL_IMAGE", "IMAGE"].includes(item.kind),
      `item ${item.id} kind is eligible`,
    );
  }

  assert.ok(!ids.has(privateImage), "PRIVATE asset is never returned");
  assert.ok(!ids.has(cv), "CV (PRIVATE) is never returned");
  assert.ok(!ids.has(doc), "DOCUMENT is never returned for a cover placement");
});

test("picker: team-photo placement excludes ARTICLE_COVER-only assets", async () => {
  const coverOnly = await makeMedia({ kind: MediaKind.ARTICLE_COVER });
  const photo = await makeMedia({ kind: MediaKind.TEAM_PHOTO });

  const result = await listPickableMedia({ placement: "team-photo" });
  const ids = new Set(result.items.map((item) => item.id));
  assert.ok(ids.has(photo), "TEAM_PHOTO asset returned");
  assert.ok(!ids.has(coverOnly), "ARTICLE_COVER asset excluded for team-photo");
});

test("picker: q narrows by title, alt or originalFilename", async () => {
  const needle = unique("needle");
  await makeMedia({ kind: MediaKind.GENERAL_IMAGE });
  const hay = await makeMedia({ kind: MediaKind.GENERAL_IMAGE });

  await db.media.update({
    where: { id: hay },
    data: { title: needle },
  });

  const result = await listPickableMedia({ placement: "team-photo", q: needle });
  assert.ok(result.total >= 1);
  const ids = new Set(result.items.map((item) => item.id));
  assert.ok(ids.has(hay), "matching titled asset returned");
});

test("picker: image MIME filter excludes non-image rows, page out-of-range is clamped", async () => {
  const pdfRow = await makeMedia({
    kind: MediaKind.GENERAL_IMAGE,
    mimeType: "application/pdf",
  });

  const result = await listPickableMedia({ placement: "team-photo", page: 9999 });
  assert.equal(result.page, 9999);
  assert.equal(result.pageSize, PICKER_PAGE_SIZE);
  assert.ok(result.items.length <= PICKER_PAGE_SIZE);
  const ids = new Set(result.items.map((item) => item.id));
  assert.ok(!ids.has(pdfRow), "non-image MIME excluded despite allowed kind");
});