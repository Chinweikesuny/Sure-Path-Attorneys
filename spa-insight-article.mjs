import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const env = readFileSync(join(process.cwd(), ".env.local"), "utf8");
const m = env.match(/^DATABASE_URL="?([^"\n]+)"?/m);
const url = m ? m[1] : undefined;
const adapter = new PrismaPg({ connectionString: url });
const db = new PrismaClient({ adapter });

const article = await db.article.findUnique({
  where: { slug: "placeholder-legal-update" },
  select: {
    slug: true, title: true, excerpt: true, body: true, coverUrl: true, coverAlt: true,
    seoTitle: true, seoDescription: true,
    author: { select: { name: true, title: true } },
    category: { select: { name: true, slug: true } },
    tags: { select: { name: true, slug: true } },
  },
});
console.log(JSON.stringify(article, null, 2));
await db.$disconnect();