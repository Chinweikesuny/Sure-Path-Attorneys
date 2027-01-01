import { db } from "@/lib/db";

const NIGERIAN_COURT_DIRECTORY = [
  {
    name: "Federal High Court of Nigeria",
    level: "Federal High Court",
    jurisdiction: "Federal",
  },
  {
    name: "Supreme Court of Nigeria",
    level: "Supreme Court",
    location: "Abuja",
    jurisdiction: "Federal",
  },
  {
    name: "Court of Appeal of Nigeria",
    level: "Court of Appeal",
    location: "Nationwide divisions",
    jurisdiction: "Federal",
  },
  {
    name: "National Industrial Court of Nigeria",
    level: "National Industrial Court",
    location: "Nationwide divisions",
    jurisdiction: "Federal",
  },
  {
    name: "High Court of the Federal Capital Territory",
    level: "FCT High Court",
    location: "Abuja",
    jurisdiction: "Federal Capital Territory",
  },
] as const;

export async function ensureNigerianCourtDirectory() {
  const existing = await db.court.findMany({
    where: {
      OR: NIGERIAN_COURT_DIRECTORY.map(({ name }) => ({
        name: { equals: name, mode: "insensitive" },
      })),
    },
    select: { name: true },
  });
  const existingNames = new Set(existing.map((court) => court.name.toLowerCase()));
  const missing = NIGERIAN_COURT_DIRECTORY.filter(
    (court) => !existingNames.has(court.name.toLowerCase()),
  );

  if (missing.length > 0) {
    await db.court.createMany({ data: missing.map((court) => ({ ...court })) });
  }
}
