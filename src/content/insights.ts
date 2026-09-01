/**
 * Insights content.
 *
 * These are SAMPLE articles written as editorial placeholders to demonstrate
 * the eventual publication design. They do not describe actual legal
 * developments and must be replaced with the firm's genuine commentary.
 *
 * Structure mirrors the eventual Prisma BlogPost model (plus parsing metadata).
 */

export type InsightCategory =
  | "Corporate"
  | "Disputes"
  | "Energy"
  | "Technology"
  | "Commentary";

export type Insight = {
  slug: string;
  title: string;
  category: InsightCategory;
  excerpt: string;
  body: string[];
  author: string;
  authorRole: string;
  date: string;
  readingTime: string;
  tags: string[];
  featured?: boolean;
  sample: boolean;
};

export const insightCategories: InsightCategory[] = [
  "Corporate",
  "Disputes",
  "Energy",
  "Technology",
  "Commentary",
];

export const insights: Insight[] = [
  {
    slug: "board-governance-nigerian-companies",
    title: "Board governance in Nigerian companies: getting the fundamentals right",
    category: "Corporate",
    excerpt:
      "A practical look at the structural essentials of board governance — and the questions directors should be asking.",
    body: [
      "Strong corporate governance is as much about discipline and clarity as it is about rules. For Nigerian companies, the fundamentals — the composition of the board, the clarity of its mandate, and the quality of the information it receives — do more to shape outcomes than any single provision of the law.",
      "Good governance begins with getting the basics right. This means a board with a coherent mandate, clear committee structures, reliable reporting and a culture in which directors can, and do, ask difficult questions.",
      "This sample article is provided as an editorial placeholder to demonstrate the publication design. It is not a statement of legal advice and does not describe a current legal development. It will be replaced with the firm's genuine commentary.",
    ],
    author: "Name to be added",
    authorRole: "Partner, Sure Path Attorneys",
    date: "August 2026",
    readingTime: "6 min read",
    tags: ["Corporate", "Governance", "Compliance"],
    featured: true,
    sample: true,
  },
  {
    slug: "strategic-approach-commercial-disputes",
    title: "A strategic approach to resolving commercial disputes",
    category: "Disputes",
    excerpt:
      "Why the most effective commercial dispute resolution begins long before proceedings are contemplated.",
    body: [
      "The best outcome in any commercial dispute is often the one that never reaches a courtroom. Effective dispute management is a strategic exercise — one that begins with a clear-eyed assessment of exposure, cost and commercial priority.",
      "This sample article is provided as an editorial placeholder to demonstrate the publication design. It is not a statement of legal advice and does not describe a current legal development. It will be replaced with the firm's genuine commentary.",
    ],
    author: "Name to be added",
    authorRole: "Partner, Sure Path Attorneys",
    date: "July 2026",
    readingTime: "5 min read",
    tags: ["Disputes", "Litigation", "ADR"],
    featured: true,
    sample: true,
  },
  {
    slug: "navigating-nigerian-digital-economy",
    title: "Navigating regulation in Nigeria's digital economy",
    category: "Technology",
    excerpt:
      "Digital ventures face a growing regulatory landscape. Knowing the rules that matter is now a competitive advantage.",
    body: [
      "Nigeria's digital economy has grown rapidly, and with growth has come a more active regulatory environment. Platforms, data processors and technology ventures now operate within a web of obligations spanning data protection, consumer protection, licensing and sector-specific regimes.",
      "This sample article is provided as an editorial placeholder to demonstrate the publication design. It is not a statement of legal advice and does not describe a current legal development. It will be replaced with the firm's genuine commentary.",
    ],
    author: "Name to be added",
    authorRole: "Associate, Sure Path Attorneys",
    date: "June 2026",
    readingTime: "4 min read",
    tags: ["Technology", "Data", "Regulation"],
    sample: true,
  },
  {
    slug: "energy-transition-what-it-means",
    title: "The energy transition and what it means for Nigerian business",
    category: "Energy",
    excerpt:
      "Shifts in the global energy landscape are reshaping opportunity and risk for Nigerian enterprises.",
    body: [
      "The global energy transition is not a single event but a long, uneven shift. For Nigerian businesses, it creates a complex mix of opportunity and exposure — new projects, new counterparties and new regulatory expectations.",
      "This sample article is provided as an editorial placeholder to demonstrate the publication design. It is not a statement of legal advice and does not describe a current legal development. It will be replaced with the firm's genuine commentary.",
    ],
    author: "Name to be added",
    authorRole: "Partner, Sure Path Attorneys",
    date: "May 2026",
    readingTime: "7 min read",
    tags: ["Energy", "Investment"],
    sample: true,
  },
  {
    slug: "contracts-that-actually-work",
    title: "Contracts that actually work in practice",
    category: "Commentary",
    excerpt:
      "The most elegant contract is of limited value if it does not translate into clear commercial behaviour.",
    body: [
      "A contract is not an end in itself. It is a tool for governing a relationship, allocating risk and giving the parties confidence to proceed. Contracts that work in practice are clear about obligations, realistic about performance and honest about the consequences of failure.",
      "This sample article is provided as an editorial placeholder to demonstrate the publication design. It is not a statement of legal advice and does not describe a current legal development. It will be replaced with the firm's genuine commentary.",
    ],
    author: "Name to be added",
    authorRole: "Associate, Sure Path Attorneys",
    date: "April 2026",
    readingTime: "5 min read",
    tags: ["Contracts", "Commercial"],
    sample: true,
  },
];

export function getInsight(slug: string): Insight | undefined {
  return insights.find((insight) => insight.slug === slug);
}

export function getInsightsByCategory(category: string): Insight[] {
  return insights.filter((insight) => insight.category === category);
}
