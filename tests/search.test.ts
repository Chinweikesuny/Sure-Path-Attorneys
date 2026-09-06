import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { db } from "@/lib/db";
import { searchPublishedContent, type SearchResult, type SearchResultKind } from "@/lib/queries/search";

const SUFFIX = Date.now().toString(36);
const unique = (word: string) => `${word}-${SUFFIX}`;
const slugFor = (word: string) => `${word.split(" ")[0].toLowerCase()}-${SUFFIX}`;

const created = {
  articles: [] as string[],
  reports: [] as string[],
  practiceAreas: [] as string[],
  jobs: [] as string[],
  members: [] as string[],
  categories: [] as string[],
  tags: [] as string[],
};

// Delete ONLY the rows this suite created — never blanket-delete existing data.
async function cleanup() {
  await db.$transaction([
    db.article.deleteMany({ where: { id: { in: created.articles } } }),
    db.monthlyReport.deleteMany({ where: { id: { in: created.reports } } }),
    db.practiceArea.deleteMany({ where: { id: { in: created.practiceAreas } } }),
    db.job.deleteMany({ where: { id: { in: created.jobs } } }),
    db.teamMember.deleteMany({ where: { id: { in: created.members } } }),
    db.category.deleteMany({ where: { id: { in: created.categories } } }),
    db.tag.deleteMany({ where: { id: { in: created.tags } } }),
  ]);
}

type Seed = {
  categoryId: string;
  authorId: string;
  titleByKind: Record<SearchResultKind, string>;
};

let seed: Seed;

before(async () => {
  const caravel = unique("caravel");

  const category = await db.category.create({
    data: { name: `${caravel} category`, slug: slugFor("caravel-category") },
  });
  created.categories.push(category.id);
  const tag = await db.tag.create({
    data: { name: `${caravel} tag`, slug: slugFor("caravel-tag") },
  });
  created.tags.push(tag.id);

  const author = await db.teamMember.create({
    data: {
      slug: slugFor("caravel-author"),
      name: `${caravel} author`,
      title: "Partner",
      position: "Partner",
      shortBio: `${caravel} authoritative bio`,
      bio: `${caravel} biographical note`,
      status: "PUBLISHED",
    },
  });
  created.members.push(author.id);
  const draftMember = await db.teamMember.create({
    data: {
      slug: slugFor("zephyr-hidden"),
      name: unique("zephyr hidden member"),
      title: "Associate",
      position: "Associate",
      shortBio: unique("zephyr hidden bio"),
      bio: "bio",
      status: "DRAFT",
    },
  });
  created.members.push(draftMember.id);

  const publishedArticle = await db.article.create({
    data: {
      slug: slugFor("caravel-doctrine"),
      title: unique("Caravel Doctrine in Maritime Practice"),
      excerpt: `${caravel} maritime excerpt`,
      body: `${caravel} maritime doctrine decisions`,
      authorId: author.id,
      categoryId: category.id,
      status: "PUBLISHED",
      publishedAt: new Date("2026-08-01T00:00:00Z"),
      tags: { connect: [{ id: tag.id }] },
    },
  });
  created.articles.push(publishedArticle.id);

  // Matches ONLY via relational taxonomies (category, tag, author) — the body
  // and title must never contain the query token.
  const relationalArticle = await db.article.create({
    data: {
      slug: slugFor("relational-beacon"),
      title: unique("Relational Beacon"),
      excerpt: unique("pure relational signal"),
      body: unique("pure relational signal extended"),
      authorId: author.id,
      categoryId: category.id,
      status: "PUBLISHED",
      publishedAt: new Date("2026-08-05T00:00:00Z"),
      tags: { connect: [{ id: tag.id }] },
    },
  });
  created.articles.push(relationalArticle.id);

  const draftArticle = await db.article.create({
    data: {
      slug: slugFor("caravel-draft"),
      title: unique("Unpublished Caravel Secrets"),
      excerpt: `${caravel} leaked`,
      body: `${caravel} draft body`,
      authorId: draftMember.id,
      categoryId: category.id,
      status: "DRAFT",
    },
  });
  created.articles.push(draftArticle.id);

  const report = await db.monthlyReport.create({
    data: {
      slug: slugFor("caravel-review"),
      title: unique("Caravel Review"),
      issueLabel: "Caravel Edition",
      summary: `${caravel} report summary`,
      body: `${caravel} report body`,
      authorId: author.id,
      isPremium: true,
      pdfUrl: "https://storage.example/private/caravel-review.pdf",
      status: "PUBLISHED",
      publishedAt: new Date("2026-07-15T00:00:00Z"),
    },
  });
  created.reports.push(report.id);

  const practiceArea = await db.practiceArea.create({
    data: {
      slug: slugFor("caravel-advisory"),
      name: unique("Caravel Advisory"),
      summary: `${caravel} practice summary`,
      description: `${caravel} practice description`,
      services: [`${caravel} adjudication`, "Marine insurance"],
      approach: `${caravel} approach`,
      status: "PUBLISHED",
    },
  });
  created.practiceAreas.push(practiceArea.id);

  const draftPracticeArea = await db.practiceArea.create({
    data: {
      slug: slugFor("caravel-draft-pa"),
      name: unique("Caravel Draft Practice"),
      summary: `${caravel} draft summary`,
      description: `${caravel} draft description`,
      services: [],
      approach: `${caravel} draft approach`,
      status: "DRAFT",
    },
  });
  created.practiceAreas.push(draftPracticeArea.id);

  const job = await db.job.create({
    data: {
      slug: slugFor("caravel-analyst"),
      title: unique("Caravel Analyst"),
      department: "Maritime",
      location: "Abuja",
      type: "FULL_TIME",
      summary: `${caravel} job summary`,
      description: `${caravel} job description`,
      requirements: [],
      status: "PUBLISHED",
      publishedAt: new Date("2026-06-01T00:00:00Z"),
    },
  });
  created.jobs.push(job.id);

  const closedJob = await db.job.create({
    data: {
      slug: slugFor("caravel-closed"),
      title: unique("Caravel Closed Post"),
      department: "Maritime",
      location: "Lagos",
      type: "CONTRACT",
      summary: `${caravel} closed summary`,
      description: `${caravel} closed description`,
      requirements: [],
      status: "CLOSED",
    },
  });
  created.jobs.push(closedJob.id);

  const paginationAuthor = await db.teamMember.create({
    data: {
      slug: slugFor("pagination-author"),
      name: unique("Hard Harbor Scholar"),
      title: "Of Counsel",
      position: "Of Counsel",
      shortBio: unique("reliable fiscal survey"),
      bio: "bio",
      status: "PUBLISHED",
    },
  });
  created.members.push(paginationAuthor.id);

  const paginationCategory = await db.category.create({
    data: { name: unique("Horizontal Taxonomy"), slug: slugFor("pagination-category") },
  });
  created.categories.push(paginationCategory.id);

  for (let i = 0; i < 13; i++) {
    const a = await db.article.create({
      data: {
        slug: `${slugFor("paginated")}-${i}`,
        title: unique(`Paginatoken Row ${i}`),
        excerpt: unique("paginatoken excerpt"),
        body: unique("paginatoken body"),
        authorId: paginationAuthor.id,
        categoryId: paginationCategory.id,
        status: "PUBLISHED",
        publishedAt: new Date(Date.UTC(2026, 0, i + 1)),
      },
    });
    created.articles.push(a.id);
  }

  seed = {
    categoryId: category.id,
    authorId: author.id,
    titleByKind: {
      article: unique("Caravel Doctrine in Maritime Practice"),
      report: unique("Caravel Review"),
      "practice-area": unique("Caravel Advisory"),
      job: unique("Caravel Analyst"),
      "team-member": `${unique("caravel")} author`,
    },
  };
});

after(async () => {
  await cleanup();
});

test("searches every published content type and builds public URLs", async () => {
  const page = await searchPublishedContent("caravel", 1);
  assert.equal(page.query, "caravel");
  assert.equal(page.page, 1);
  // published article + relational article + report + practice area + job + author
  assert.equal(page.total, 6);
  assert.equal(page.results.length, 6);

  const byKind = new Map<SearchResultKind, SearchResult>();
  for (const result of page.results) byKind.set(result.kind, result);

  const articleHits = page.results.filter((r) => r.kind === "article");
  assert.equal(articleHits.length, 2, "published + relational article");
  const doctrineArticle = articleHits.find((r) => r.title === seed.titleByKind.article);
  assert.ok(doctrineArticle);
  assert.equal(doctrineArticle.url, `/insights/caravel-doctrine-${SUFFIX}`);

  assert.equal(byKind.get("report")?.title, seed.titleByKind.report);
  assert.ok(byKind.get("report")?.url.startsWith("/reports/"));
  assert.equal(byKind.get("practice-area")?.title, seed.titleByKind["practice-area"]);
  assert.ok(byKind.get("practice-area")?.url.startsWith("/practice-areas/"));
  assert.equal(byKind.get("job")?.title, seed.titleByKind.job);
  assert.ok(byKind.get("job")?.url.startsWith("/careers/"));
  assert.equal(byKind.get("team-member")?.title, seed.titleByKind["team-member"]);
  assert.ok(byKind.get("team-member")?.url.startsWith("/our-people/"));

  // Articles/reports/jobs carry their publication date; practice areas/team do not.
  assert.ok(byKind.get("article")?.publishedAt);
  assert.ok(byKind.get("report")?.publishedAt);
  assert.equal(byKind.get("practice-area")?.publishedAt, null);
  assert.equal(byKind.get("team-member")?.publishedAt, null);
});

test("excludes unpublished and non-public rows", async () => {
  const page = await searchPublishedContent("caravel", 1);
  const titles = page.results.map((r) => r.title);
  assert.ok(!titles.some((t) => t.includes("Unpublished")), "draft article leaked");
  assert.ok(!titles.some((t) => t.includes("Closed")), "closed job leaked");
  assert.ok(!titles.some((t) => t.includes("Draft Practice")), "draft practice area leaked");
  assert.ok(!titles.some((t) => t.includes("zephyr")), "draft team member leaked");

  // A term that exists ONLY inside draft rows must match nothing.
  const ghost = await searchPublishedContent(unique("zephyr"), 1);
  assert.equal(ghost.total, 0);
  assert.equal(ghost.results.length, 0);
});

test("surfaces relational-only matches at the fixed boost, exclusive of text matches", async () => {
  const page = await searchPublishedContent("caravel", 1);
  const relational = page.results.find((r) => r.title === unique("Relational Beacon"));
  assert.ok(relational, "category/tag/author-only match should appear");
  assert.equal(relational.kind, "article");
  assert.equal(relational.rank, 0.01);

  const textMatch = page.results.find((r) => r.title === seed.titleByKind.article);
  assert.ok(textMatch);
  assert.ok(textMatch.rank > relational.rank, "text matches should outrank relational-only matches");
});

test("matches multi-word phrases and enum-derived words", async () => {
  const fullTime = await searchPublishedContent("caravel full time", 1);
  const jobHit = fullTime.results.find((r) => r.kind === "job");
  assert.ok(jobHit, "FULL_TIME enum word 'full time' should match the job");

  const phrase = await searchPublishedContent("maritime doctrine", 1);
  assert.ok(
    phrase.results.some((r) => r.title === seed.titleByKind.article),
    "phrase terms should match the published article",
  );
});

test("paginates at the fixed page size and clamps deep requests", async () => {
  const page1 = await searchPublishedContent("paginatoken", 1);
  assert.equal(page1.total, 13);
  assert.equal(page1.totalPages, 2);
  assert.equal(page1.results.length, 12);
  assert.equal(page1.page, 1);

  const page2 = await searchPublishedContent("paginatoken", 2);
  assert.equal(page2.results.length, 1);
  assert.equal(page2.page, 2);

  const deep = await searchPublishedContent("paginatoken", 999);
  assert.equal(deep.page, 2);
  assert.equal(deep.results.length, 1);

  const firstTitles = page1.results.map((r) => r.title);
  const rerun = await searchPublishedContent("paginatoken", 1);
  assert.deepEqual(rerun.results.map((r) => r.title), firstTitles, "ordering must be deterministic");
});

test("result payloads never expose internal ids, slugs or premium PDF URLs", async () => {
  const page = await searchPublishedContent("caravel", 1);
  assert.ok(page.results.length > 0);
  const allowedKeys = new Set(["kind", "title", "url", "summary", "publishedAt", "rank"]);
  for (const result of page.results) {
    assert.deepEqual(Object.keys(result).sort(), [...allowedKeys].sort());
    for (const key of ["id", "slug", "pdfUrl", "objectKey", "coverMediaId", "pdfMediaId"]) {
      assert.ok(!(key in result), `payload must not expose '${key}'`);
    }
    if (result.kind === "report") {
      assert.ok(!result.url.includes(".pdf"), "report results link to the reading page, not a PDF");
    }
  }
});

test("no matches yields an empty page 1", async () => {
  const page = await searchPublishedContent("zzzznonsensecaravelxyz", 1);
  assert.equal(page.total, 0);
  assert.equal(page.totalPages, 0);
  assert.equal(page.page, 1);
  assert.deepEqual(page.results, []);
});