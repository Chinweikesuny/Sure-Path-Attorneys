import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const env = readFileSync(join(process.cwd(), ".env.local"), "utf8");
const m = env.match(/^DATABASE_URL="?([^"\n]+)"?/m);
const url = m ? m[1] : undefined;
const adapter = new PrismaPg({ connectionString: url });
const db = new PrismaClient({ adapter });

const [articles, categories, tags, team, published] = await Promise.all([
  db.article.findMany({ select: { id: true, slug: true, title: true, status: true, categoryId: true, authorId: true, publishedAt: true } }),
  db.category.findMany({ select: { id: true, slug: true, name: true, order: true } }),
  db.tag.findMany({ select: { id: true, slug: true, name: true } }),
  db.teamMember.findMany({ select: { id: true, name: true, slug: true, status: true, title: true } }),
  db.article.count({ where: { status: "PUBLISHED" } }),
]);
console.log("ARTICLES:", JSON.stringify(articles, null, 1));
console.log("CATEGORIES:", JSON.stringify(categories, null, 1));
console.log("TAGS:", JSON.stringify(tags, null, 1));
console.log("TEAM:", JSON.stringify(team, null, 1));
console.log("PUBLISHED articles:", published);
await db.$disconnect();