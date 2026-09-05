-- AlterTable
ALTER TABLE "monthly_reports" ADD COLUMN     "authorId" TEXT,
ADD COLUMN     "coverMediaId" TEXT,
ADD COLUMN     "isPremium" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "issueDate" TIMESTAMP(3),
ADD COLUMN     "issueNumber" INTEGER,
ADD COLUMN     "pdfMediaId" TEXT;

-- CreateTable
CREATE TABLE "report_download_leads" (
    "id" TEXT NOT NULL,
    "reportId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "organisation" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "report_download_leads_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "report_download_leads_reportId_createdAt_idx" ON "report_download_leads"("reportId", "createdAt");

-- CreateIndex
CREATE INDEX "report_download_leads_email_createdAt_idx" ON "report_download_leads"("email", "createdAt");

-- CreateIndex
CREATE INDEX "monthly_reports_authorId_idx" ON "monthly_reports"("authorId");

-- AddForeignKey
ALTER TABLE "monthly_reports" ADD CONSTRAINT "monthly_reports_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "team_members"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "monthly_reports" ADD CONSTRAINT "monthly_reports_coverMediaId_fkey" FOREIGN KEY ("coverMediaId") REFERENCES "media"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "monthly_reports" ADD CONSTRAINT "monthly_reports_pdfMediaId_fkey" FOREIGN KEY ("pdfMediaId") REFERENCES "media"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_download_leads" ADD CONSTRAINT "report_download_leads_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "monthly_reports"("id") ON DELETE CASCADE ON UPDATE CASCADE;
