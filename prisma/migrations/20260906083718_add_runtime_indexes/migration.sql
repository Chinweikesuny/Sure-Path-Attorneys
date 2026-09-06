-- DropIndex
DROP INDEX "admin_invitations_email_idx";

-- CreateIndex
CREATE INDEX "audit_logs_entityType_createdAt_idx" ON "audit_logs"("entityType", "createdAt");

-- CreateIndex
CREATE INDEX "auth_verifications_identifier_idx" ON "auth_verifications"("identifier");

-- CreateIndex
CREATE INDEX "job_applications_createdAt_idx" ON "job_applications"("createdAt");

-- CreateIndex
CREATE INDEX "media_createdAt_idx" ON "media"("createdAt");

-- CreateIndex
CREATE INDEX "media_updatedAt_idx" ON "media"("updatedAt");

-- CreateIndex
CREATE INDEX "media_objectKey_idx" ON "media"("objectKey");
