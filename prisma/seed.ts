/**
 * Prisma seed for Sure Path Attorneys (Phase 3).
 *
 * Seeds *placeholder/provisional* content so the DB-backed public routes can
 * render. Every entity seeded here mirrors the illustrative placeholders that
 * previously lived in `src/content/*`. None of these are real lawyers,
 * practice offerings or publications — they must be replaced with genuine firm
 * data (via the Phase-10 Admin CMS or future seeds) before launch.
 *
 * Run:  npx prisma db seed
 */

import { PrismaClient, PublishStatus, JobStatus, JobType } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

const PLACEHOLDER_NOTE =
  "This is placeholder content marked as such. It must be replaced with genuine firm data before launch.";

const PLACEHOLDER_ARTICLE_BODY = `# Placeholder insight

This is **placeholder** article content for the Sure Path Attorneys development
environment. It exists so the DB-backed insights routes can render during the
build-out of Phase 3. It must be replaced with a genuine firm-authored
publication before launch.`;

const PLACEHOLDER_REPORT_BODY = `# Placeholder monthly report

This is **placeholder** monthly-report content. It exists so the DB-backed
reports routes can render during the build-out of Phase 3. It must be replaced
with a genuine firm-issued report before launch.`;

const PLACEHOLDER_JOB_DESCRIPTION = `This is a **placeholder** vacancy used to exercise the careers data model during
Phase 3. It is not a real, open role. Replace with genuine hiring briefs before
launch.`;

async function seedPracticeAreas() {
  const areas = [
    {
      slug: "corporate-commercial",
      name: "Corporate & Commercial",
      summary: "Company structuring, governance and everyday commercial transactions.",
      description:
        "Provisional placeholder describing corporate & commercial practice. Replace with the firm's real description before launch.",
      services: [
        "Company incorporation and restructuring",
        "Corporate governance and compliance",
        "Joint ventures and commercial contracts",
      ],
      approach:
        "Provisional placeholder approach statement — to be replaced before launch.",
      order: 1,
    },
    {
      slug: "dispute-resolution-litigation",
      name: "Dispute Resolution & Litigation",
      summary: "Court advocacy, arbitration and strategic dispute management.",
      description:
        "Provisional placeholder describing dispute resolution practice. Replace before launch.",
      services: [
        "Civil and commercial litigation",
        "Arbitration and alternative dispute resolution",
        "Debt recovery and enforcement",
      ],
      approach: "Provisional placeholder approach statement — to be replaced.",
      order: 2,
    },
    {
      slug: "real-estate-property",
      name: "Real Estate & Property",
      summary: "Property acquisition, development and conveyancing advice.",
      description:
        "Provisional placeholder describing real estate practice. Replace before launch.",
      services: [
        "Property acquisition and development",
        "Conveyancing and due diligence",
        "Land and property dispute advisory",
      ],
      approach: "Provisional placeholder approach statement — to be replaced.",
      order: 3,
    },
  ];

  for (const area of areas) {
    await prisma.practiceArea.upsert({
      where: { slug: area.slug },
      update: {},
      create: { ...area, provisional: true, status: PublishStatus.PUBLISHED },
    });
  }
  return prisma.practiceArea.findMany();
}

async function seedTeam(practiceAreas: { id: string; slug: string }[]) {
  const areaBySlug = new Map(practiceAreas.map((a) => [a.slug, a.id]));
  const members = [
    {
      slug: "name-to-be-added-one",
      name: "Name to be added",
      title: "Partner",
      position: "Partner",
      shortBio:
        "A senior member of the firm, to be profiled with an accompanying biography.",
      bio: "This profile is a placeholder. The biography for this partner will be supplied by the firm before launch.",
      education: ["To be supplied by the firm"],
      qualifications: ["Bar admission — details to be confirmed"],
      memberships: ["Professional memberships to be confirmed"],
      publications: ["Selected publications to be confirmed"],
      barAdmissions: ["To be supplied by the firm"],
      languages: ["To be supplied by the firm"],
      featured: true,
      order: 1,
      areaSlugs: ["corporate-commercial", "dispute-resolution-litigation"],
    },
    {
      slug: "name-to-be-added-two",
      name: "Name to be added",
      title: "Partner",
      position: "Partner",
      shortBio:
        "A member of the firm with a focus on dispute resolution and advisory work.",
      bio: "This profile is a placeholder. The biography for this partner will be supplied by the firm before launch.",
      education: ["To be supplied by the firm"],
      qualifications: ["Bar admission — details to be confirmed"],
      memberships: ["Professional memberships to be confirmed"],
      publications: ["Selected publications to be confirmed"],
      barAdmissions: ["To be supplied by the firm"],
      languages: ["To be supplied by the firm"],
      featured: true,
      order: 2,
      areaSlugs: ["dispute-resolution-litigation"],
    },
    {
      slug: "name-to-be-added-three",
      name: "Name to be added",
      title: "Associate",
      position: "Associate",
      shortBio:
        "An associate member of the firm, to be profiled with an accompanying biography.",
      bio: "This profile is a placeholder. The biography for this associate will be supplied by the firm before launch.",
      education: ["To be supplied by the firm"],
      qualifications: ["Bar admission — details to be confirmed"],
      memberships: ["Professional memberships to be confirmed"],
      publications: ["Selected publications to be confirmed"],
      barAdmissions: ["To be supplied by the firm"],
      languages: ["To be supplied by the firm"],
      featured: false,
      order: 3,
      areaSlugs: ["real-estate-property"],
    },
  ];

  for (const m of members) {
    const { areaSlugs, ...memberData } = m;
    await prisma.teamMember.upsert({
      where: { slug: m.slug },
      update: {},
      create: {
        ...memberData,
        status: PublishStatus.PUBLISHED,
        practiceAreas: {
          connect: areaSlugs
            .map((s) => areaBySlug.get(s))
            .filter(Boolean)
            .map((id) => ({ id: id as string })),
        },
      },
    });
  }
}

async function seedTaxonomy() {
  await prisma.category.upsert({
    where: { slug: "legal-updates" },
    update: {},
    create: { slug: "legal-updates", name: "Legal Updates", order: 1 },
  });
  await prisma.tag.upsert({
    where: { slug: "corporate-law" },
    update: {},
    create: { slug: "corporate-law", name: "Corporate Law" },
  });
  await prisma.tag.upsert({
    where: { slug: "dispute-resolution" },
    update: {},
    create: { slug: "dispute-resolution", name: "Dispute Resolution" },
  });
}

async function seedSiteSettings() {
  await prisma.siteSetting.upsert({
    where: { id: "singleton" },
    update: {},
    create: {
      id: "singleton",
      siteName: "Sure Path Attorneys",
      tagline: "Commercial, Dispute Resolution & Advisory",
      description:
        "Sure Path Attorneys is a full-service Nigerian law firm. Provisional description to be confirmed.",
      url: "https://surepathattorneys.example",
      locale: "en_NG",
      businessHours: "8:00am – 5:00pm, Monday to Friday",
      contactAddress: "No 10 Zambezi Crescent, Adjacent INEC Headquarters, Maitama, FCT, Abuja",
      contactPhone: "+234 803 957 7007, +234 815 620 7798",
      contactEmail: "info@surepathattorneys.example",
      contactCareersEmail: "careers@surepathattorneys.example",
      legalDisclaimer:
        "Content is provided for general information only and does not constitute legal advice. [PLACEHOLDER]",
    },
  });
}

async function seedInsights() {
  const author = await prisma.teamMember.findUnique({
    where: { slug: "name-to-be-added-one" },
    select: { id: true, name: true },
  });
  const category = await prisma.category.findUnique({
    where: { slug: "legal-updates" },
    select: { id: true },
  });
  const tagA = await prisma.tag.findUnique({
    where: { slug: "corporate-law" },
    select: { id: true },
  });
  const tagB = await prisma.tag.findUnique({
    where: { slug: "dispute-resolution" },
    select: { id: true },
  });
  if (!author || !category) {
    console.warn("Skipping article seed: author/category placeholder not present.");
    return;
  }
  const tags = [tagA, tagB].filter(Boolean).map((t) => ({ id: t!.id }));

  await prisma.article.upsert({
    where: { slug: "placeholder-legal-update" },
    update: {},
    create: {
      slug: "placeholder-legal-update",
      title: "Legal Update: A Placeholder Insight",
      excerpt:
        "Placeholder insight text used to exercise the insights data model. Not real legal commentary.",
      body: PLACEHOLDER_ARTICLE_BODY,
      authorId: author.id,
      categoryId: category.id,
      publishedAt: new Date("2026-08-01T09:00:00.000Z"),
      status: PublishStatus.PUBLISHED,
      tags: { connect: tags },
    },
  });
}

async function seedReports() {
  await prisma.monthlyReport.upsert({
    where: { slug: "placeholder-monthly-report" },
    update: {},
    create: {
      slug: "placeholder-monthly-report",
      title: "Monthly Report — Placeholder",
      issueLabel: "August 2026",
      summary:
        "Placeholder monthly report used to exercise the report data model. Replace with a genuine firm issue before launch.",
      body: PLACEHOLDER_REPORT_BODY,
      publishedAt: new Date("2026-08-20T09:00:00.000Z"),
      status: PublishStatus.PUBLISHED,
    },
  });
}

async function seedJobs() {
  const area = await prisma.practiceArea.findUnique({
    where: { slug: "corporate-commercial" },
    select: { name: true },
  });
  await prisma.job.upsert({
    where: { slug: "placeholder-associate-solicitor" },
    update: {},
    create: {
      slug: "placeholder-associate-solicitor",
      title: "Associate Solicitor (Placeholder Vacancy)",
      department: area?.name ?? "Corporate & Commercial",
      location: "Lagos, Nigeria [PLACEHOLDER]",
      type: JobType.FULL_TIME,
      summary:
        "Placeholder vacancy to exercise the careers data model. This is not a real, open role.",
      description: PLACEHOLDER_JOB_DESCRIPTION,
      requirements: [
        "Qualifications and experience to be confirmed",
        "Call to the Nigerian Bar — to be confirmed",
      ],
      publishedAt: new Date("2026-08-25T09:00:00.000Z"),
      status: JobStatus.PUBLISHED,
    },
  });
}

async function main() {
  console.log("Seeding placeholder content for Sure Path Attorneys...");
  const areas = await seedPracticeAreas();
  await seedTeam(areas);
  await seedTaxonomy();
  await seedSiteSettings();
  await seedInsights();
  await seedReports();
  await seedJobs();
  console.log("Seed complete. All content is placeholder/provisional — see notes above.");
  console.log(PLACEHOLDER_NOTE);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
