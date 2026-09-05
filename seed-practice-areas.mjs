// Practice Areas — controlled seed / reconciliation script (Phase 9).
//
// One-time migration of the provisional static practice-area content
// (src/content/practice-areas.ts) into the PracticeArea database table.
//
// Safety contract:
//   - Idempotent: safe to run any number of times. Existing rows are never
//     updated or overwritten, so admin edits are preserved.
//   - No duplicates: `createMany` + `skipDuplicates` is keyed on the unique
//     `slug` column.
//   - Preserves slugs and the editorial `order`.
//   - Seeded rows are PUBLISHED + `provisional: true`, replicating the previous
//     static public surface exactly; flip `provisional` off as content is
//     confirmed, or withdraw areas via the admin CMS (draft/archive).
//
// The data below intentionally mirrors src/content/practice-areas.ts — keep
// the two in sync while that file remains the reference copy.
//
// Usage:
//   node seed-practice-areas.mjs
//   (reads DATABASE_URL from .env.local, like the other repo-root scripts)

import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const env = readFileSync(join(process.cwd(), ".env.local"), "utf8");
const m = env.match(/^DATABASE_URL="?([^"\n]+)"?/m);
const url = m ? m[1] : undefined;
if (!url) {
  console.error("DATABASE_URL not found in .env.local");
  process.exit(1);
}

const adapter = new PrismaPg({ connectionString: url });
const db = new PrismaClient({ adapter });

const seedAreas = [
  {
    slug: "corporate-commercial",
    name: "Corporate & Commercial",
    summary:
      "Company structuring, governance and everyday commercial transactions.",
    description:
      "We advise on the full lifecycle of a business in Nigeria — from formation and structuring to governance, joint ventures, mergers and ongoing commercial arrangements. Our work is practical, commercial and grounded in a clear understanding of how Nigerian enterprises actually operate.",
    services: [
      "Company incorporation and restructuring",
      "Corporate governance and compliance",
      "Joint ventures, partnerships and shareholders' arrangements",
      "Commercial contracts and agreements",
      "Mergers, acquisitions and due diligence",
    ],
    approach:
      "We pair technical legal rigour with a commercially minded, plain-spoken approach — advising on what the law requires and what the transaction demands.",
    order: 1,
  },
  {
    slug: "dispute-resolution-litigation",
    name: "Dispute Resolution & Litigation",
    summary:
      "Court advocacy, arbitration and strategic dispute management.",
    description:
      "We represent clients across Nigerian courts, tribunals and arbitration, managing disputes with discipline and a clear eye on commercial outcome. We favour resolution where it serves the client, and advocacy where it is required.",
    services: [
      "Civil and commercial litigation",
      "Arbitration and alternative dispute resolution",
      "Debt recovery and enforcement",
      "Pre-action strategy and risk assessment",
      "Enforcement of judgments and awards",
    ],
    approach:
      "We build each case on a clear strategic plan — assessing exposure, preserving positions, and pursuing the most efficient route to a favourable result.",
    order: 2,
  },
  {
    slug: "energy-natural-resources",
    name: "Energy & Natural Resources",
    summary:
      "Oil, gas and power across the Nigerian energy landscape.",
    description:
      "We advise clients across the energy and extractives sectors, supporting negotiation, regulation, and the commercial structuring of projects and agreements in a fast-moving regulatory environment.",
    services: [
      "Oil and gas agreements and regulation",
      "Power sector and independent power projects",
      "Mining and other natural resource ventures",
      "Regulatory compliance and licensing",
      "Local content matters",
    ],
    approach:
      "Energy matters turn on technical and regulatory detail. We combine careful legal analysis with the practical understanding required to move projects forward.",
    order: 3,
  },
  {
    slug: "real-estate-property",
    name: "Real Estate & Property",
    summary:
      "Acquisitions, development, leasing and land matters.",
    description:
      "We assist with the acquisition, development and management of real estate interests — from title due diligence and documentation through to commercial leasing and project structuring.",
    services: [
      "Acquisitions, sales and title due diligence",
      "Commercial and residential leasing",
      "Development and construction arrangements",
      "Land and property regulatory matters",
      "Securitisation of property assets",
    ],
    approach:
      "Property transactions hinge on clean title and clear documentation. We protect our clients' interests at every step of the process.",
    order: 4,
  },
  {
    slug: "technology-media-communications",
    name: "Technology, Media & Communications",
    summary:
      "Digital ventures, data, media and licensing.",
    description:
      "We advise technology companies, platforms and media businesses on the legal and regulatory framework shaping Nigeria's digital economy — from licensing and liability to data and consumer protection.",
    services: [
      "Technology contracts and platform terms",
      "Data protection and compliance",
      "Media and telecommunications licensing",
      "Intellectual property in digital environments",
      "Regulatory and consumer protection matters",
    ],
    approach:
      "The digital economy moves quickly; so must legal advice. We give clear, current guidance that keeps pace with innovation without compromising compliance.",
    order: 5,
  },
  {
    slug: "banking-finance",
    name: "Banking & Finance",
    summary:
      "Lending, security and financial services regulation.",
    description:
      "We advise banks, lenders and borrowers on credit facilities, security, and the regulatory framework governing financial services in Nigeria.",
    services: [
      "Facility and loan documentation",
      "Security, guarantees and enforcement",
      "Financial services regulatory compliance",
      "Fintech and payment systems",
      "Restructuring and refinancing",
    ],
    approach:
      "Finance work demands precision and speed. We document transactions cleanly and anticipate the issues that matter to lenders and borrowers alike.",
    order: 6,
  },
  {
    slug: "intellectual-property",
    name: "Intellectual Property",
    summary:
      "Protection and commercialisation of brands and creations.",
    description:
      "We help clients identify, protect and commercialise their intellectual property — trade marks, copyright, designs and trade secrets — and enforce their rights when they are threatened.",
    services: [
      "Trade mark, patent and design registration",
      "Licensing and assignment",
      "Brand protection and anti-counterfeiting",
      "IP due diligence and strategy",
      "Enforcement and dispute resolution",
    ],
    approach:
      "Valuable ideas deserve durable protection. We build IP strategy around the client's commercial goals, not just their filings.",
    order: 7,
  },
  {
    slug: "regulatory-compliance",
    name: "Regulatory & Compliance",
    summary:
      "Navigating the rules that govern modern business.",
    description:
      "We help businesses understand and satisfy the regulatory requirements that apply to them, establishing practical compliance frameworks that reduce risk and build trust with regulators.",
    services: [
      "Regulatory compliance programmes",
      "Licensing and regulatory applications",
      "Anti-money-laundering and sanctions",
      "Investigations and regulatory responses",
      "Compliance training and internal reviews",
    ],
    approach:
      "We translate regulatory obligations into clear, workable action — so compliance is embedded in how a business operates, not bolted on after the fact.",
    order: 8,
  },
];

try {
  const result = await db.practiceArea.createMany({
    data: seedAreas.map((area) => ({
      ...area,
      status: "PUBLISHED",
      provisional: true,
    })),
    skipDuplicates: true,
  });

  const total = await db.practiceArea.count();
  console.log(
    `Seeded ${result.count} new practice area(s); table now has ${total} row(s). ` +
      "Existing rows (matching slugs) were left untouched.",
  );
} finally {
  await db.$disconnect();
}