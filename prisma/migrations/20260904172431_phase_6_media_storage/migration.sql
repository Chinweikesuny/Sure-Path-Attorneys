-- CreateEnum
CREATE TYPE "MediaVisibility" AS ENUM ('PUBLIC', 'PRIVATE');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "MediaKind" ADD VALUE 'TEAM_PHOTO';
ALTER TYPE "MediaKind" ADD VALUE 'ARTICLE_COVER';
ALTER TYPE "MediaKind" ADD VALUE 'GENERAL_IMAGE';
ALTER TYPE "MediaKind" ADD VALUE 'MONTHLY_REPORT';
ALTER TYPE "MediaKind" ADD VALUE 'CV';
ALTER TYPE "MediaKind" ADD VALUE 'GENERAL_DOCUMENT';

-- AlterTable
ALTER TABLE "job_applications" ADD COLUMN     "cvMediaId" TEXT;

-- AlterTable
ALTER TABLE "media" ADD COLUMN     "description" TEXT,
ADD COLUMN     "objectKey" TEXT,
ADD COLUMN     "originalFilename" TEXT,
ADD COLUMN     "uploadedById" TEXT,
ADD COLUMN     "visibility" "MediaVisibility" NOT NULL DEFAULT 'PUBLIC';

-- CreateIndex
CREATE INDEX "media_kind_idx" ON "media"("kind");

-- CreateIndex
CREATE INDEX "media_visibility_idx" ON "media"("visibility");

-- CreateIndex
CREATE INDEX "media_uploadedById_idx" ON "media"("uploadedById");

-- AddForeignKey
ALTER TABLE "job_applications" ADD CONSTRAINT "job_applications_cvMediaId_fkey" FOREIGN KEY ("cvMediaId") REFERENCES "media"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "media" ADD CONSTRAINT "media_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "admin_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
