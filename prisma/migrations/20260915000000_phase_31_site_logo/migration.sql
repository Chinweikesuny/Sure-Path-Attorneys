-- AlterTable
ALTER TABLE "site_settings" ADD COLUMN     "logoMediaId" TEXT;

-- CreateIndex
CREATE INDEX "site_settings_logoMediaId_idx" ON "site_settings"("logoMediaId");

-- AddForeignKey
ALTER TABLE "site_settings" ADD CONSTRAINT "site_settings_logoMediaId_fkey" FOREIGN KEY ("logoMediaId") REFERENCES "media"("id") ON DELETE SET NULL ON UPDATE CASCADE;