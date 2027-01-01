import { defineConfig, env } from "prisma/config";
import { existsSync } from "node:fs";

if (existsSync(".env.local")) {
  // Node's built-in .env loader (no dotenv dependency).
  // Load local overrides so Prisma CLI / Migrate see DATABASE_URL for the datasource.
  (process as unknown as { loadEnvFile?: (p: string) => void }).loadEnvFile?.(".env.local");
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "node prisma/seed.ts",
  },
  datasource: {
    url: process.env.DIRECT_URL?.trim() || env("DATABASE_URL"),
  },
});
