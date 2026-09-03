-- AlterEnum
ALTER TYPE "JobStatus" ADD VALUE 'ARCHIVED';

-- AlterTable
ALTER TABLE "jobs" ADD COLUMN "seoTitle" TEXT,
ADD COLUMN "seoDescription" TEXT;
