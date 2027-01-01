import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

/**
 * Prisma client singleton.
 *
 * Next.js hot-reloads modules in development, which would otherwise spawn a
 * new PrismaClient per reload. Attaching the client to `globalThis` reuses a
 * single connection across reloads.
 *
 * Prisma 7 requires a driver adapter; we use the PostgreSQL driver adapter
 * (`PrismaPg`) pointed at the DATABASE_URL (dedicated `surepath_app` role).
 */

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

const globalDatabaseUrl = process.env.DATABASE_URL;

function createPrismaClient() {
  const adapter = new PrismaPg({
    connectionString: globalDatabaseUrl,
    max: Number(process.env.DB_POOL_MAX ?? 2),
    connectionTimeoutMillis: 10_000,
    idleTimeoutMillis: 10_000,
  });
  return new PrismaClient({
    adapter,
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });
}

export const db = globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = db;
}
