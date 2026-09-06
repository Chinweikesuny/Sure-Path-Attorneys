-- CreateEnum
CREATE TYPE "AdminNotificationType" AS ENUM ('ENQUIRY_ASSIGNED', 'APPLICATION_SUBMITTED', 'REPORT_LEAD_CAPTURED');

-- CreateTable
CREATE TABLE "admin_notifications" (
    "id" TEXT NOT NULL,
    "toAdminId" TEXT NOT NULL,
    "type" "AdminNotificationType" NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "payload" JSONB,
    "eventKey" TEXT,
    "readAt" TIMESTAMP(3),
    "dismissedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "admin_notifications_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "admin_notifications_eventKey_key" ON "admin_notifications"("eventKey");

-- CreateIndex
CREATE INDEX "admin_notifications_toAdminId_createdAt_idx" ON "admin_notifications"("toAdminId", "createdAt");

-- CreateIndex
CREATE INDEX "admin_notifications_toAdminId_readAt_dismissedAt_idx" ON "admin_notifications"("toAdminId", "readAt", "dismissedAt");

-- AddForeignKey
ALTER TABLE "admin_notifications" ADD CONSTRAINT "admin_notifications_toAdminId_fkey" FOREIGN KEY ("toAdminId") REFERENCES "admin_users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
