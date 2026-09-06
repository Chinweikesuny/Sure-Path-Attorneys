-- AlterTable
ALTER TABLE "enquiries" ADD COLUMN     "followUpAt" TIMESTAMP(3),
ADD COLUMN     "lastContactedAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "enquiries_status_followUpAt_idx" ON "enquiries"("status", "followUpAt");
