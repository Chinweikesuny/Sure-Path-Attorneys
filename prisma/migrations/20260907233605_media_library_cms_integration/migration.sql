-- AlterTable
ALTER TABLE "articles" ADD COLUMN     "coverMediaId" TEXT;

-- AlterTable
ALTER TABLE "team_members" ADD COLUMN     "photoMediaId" TEXT;

-- CreateIndex
CREATE INDEX "articles_coverMediaId_idx" ON "articles"("coverMediaId");

-- CreateIndex
CREATE INDEX "team_members_photoMediaId_idx" ON "team_members"("photoMediaId");

-- AddForeignKey
ALTER TABLE "team_members" ADD CONSTRAINT "team_members_photoMediaId_fkey" FOREIGN KEY ("photoMediaId") REFERENCES "media"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "articles" ADD CONSTRAINT "articles_coverMediaId_fkey" FOREIGN KEY ("coverMediaId") REFERENCES "media"("id") ON DELETE SET NULL ON UPDATE CASCADE;
