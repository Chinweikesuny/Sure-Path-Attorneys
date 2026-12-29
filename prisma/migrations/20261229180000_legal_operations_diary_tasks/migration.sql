CREATE TYPE "DiaryEventType" AS ENUM ('HEARING','MENTION','RULING','JUDGMENT','FILING_DEADLINE','MEETING','CLIENT_CONFERENCE','ARBITRATION_SESSION','MEDIATION_SESSION','OTHER');
CREATE TYPE "DiaryEventStatus" AS ENUM ('SCHEDULED','COMPLETED','ADJOURNED','CANCELLED');
CREATE TYPE "TaskStatus" AS ENUM ('TODO','IN_PROGRESS','BLOCKED','COMPLETED','CANCELLED');
CREATE TYPE "TaskPriority" AS ENUM ('LOW','NORMAL','HIGH','URGENT');
CREATE TYPE "MatterDocumentType" AS ENUM ('COURT_PROCESS','COURT_ORDER','EVIDENCE','CORRESPONDENCE','CLIENT_DOCUMENT','LEGAL_OPINION','AGREEMENT','PLEADING','BRIEF','OTHER');

CREATE TABLE "diary_events" (
"id" TEXT NOT NULL,"title" TEXT NOT NULL,"description" TEXT,"eventType" "DiaryEventType" NOT NULL,
"status" "DiaryEventStatus" NOT NULL DEFAULT 'SCHEDULED',"startsAt" TIMESTAMP(3) NOT NULL,"endsAt" TIMESTAMP(3),
"allDay" BOOLEAN NOT NULL DEFAULT false,"location" TEXT,"courtroom" TEXT,"reminderAt" TIMESTAMP(3),
"matterId" TEXT,"courtId" TEXT,"judgeId" TEXT,"assignedStaffId" TEXT,"createdById" TEXT,
"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"updatedAt" TIMESTAMP(3) NOT NULL,
CONSTRAINT "diary_events_pkey" PRIMARY KEY ("id"));
CREATE TABLE "matter_tasks" (
"id" TEXT NOT NULL,"title" TEXT NOT NULL,"description" TEXT,"status" "TaskStatus" NOT NULL DEFAULT 'TODO',
"priority" "TaskPriority" NOT NULL DEFAULT 'NORMAL',"dueAt" TIMESTAMP(3),"completedAt" TIMESTAMP(3),
"matterId" TEXT,"assignedStaffId" TEXT,"assignedAdminId" TEXT,"createdById" TEXT,
"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"updatedAt" TIMESTAMP(3) NOT NULL,
CONSTRAINT "matter_tasks_pkey" PRIMARY KEY ("id"));
CREATE TABLE "matter_activities" (
"id" TEXT NOT NULL,"matterId" TEXT NOT NULL,"authorId" TEXT,"activityType" TEXT NOT NULL,
"summary" TEXT NOT NULL,"details" TEXT,"occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,CONSTRAINT "matter_activities_pkey" PRIMARY KEY ("id"));
CREATE TABLE "matter_documents" (
"id" TEXT NOT NULL,"matterId" TEXT NOT NULL,"title" TEXT NOT NULL,"documentType" "MatterDocumentType" NOT NULL DEFAULT 'OTHER',
"description" TEXT,"storageKey" TEXT NOT NULL,"originalFilename" TEXT NOT NULL,"mimeType" TEXT,"sizeBytes" BIGINT,
"visibility" "MediaVisibility" NOT NULL DEFAULT 'PRIVATE',"uploadedById" TEXT,
"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"updatedAt" TIMESTAMP(3) NOT NULL,
CONSTRAINT "matter_documents_pkey" PRIMARY KEY ("id"));

CREATE INDEX "diary_events_startsAt_status_idx" ON "diary_events"("startsAt","status");
CREATE INDEX "diary_events_matterId_startsAt_idx" ON "diary_events"("matterId","startsAt");
CREATE INDEX "diary_events_assignedStaffId_startsAt_idx" ON "diary_events"("assignedStaffId","startsAt");
CREATE INDEX "diary_events_courtId_startsAt_idx" ON "diary_events"("courtId","startsAt");
CREATE INDEX "matter_tasks_status_dueAt_idx" ON "matter_tasks"("status","dueAt");
CREATE INDEX "matter_tasks_assignedStaffId_status_dueAt_idx" ON "matter_tasks"("assignedStaffId","status","dueAt");
CREATE INDEX "matter_tasks_assignedAdminId_status_dueAt_idx" ON "matter_tasks"("assignedAdminId","status","dueAt");
CREATE INDEX "matter_tasks_matterId_dueAt_idx" ON "matter_tasks"("matterId","dueAt");
CREATE INDEX "matter_activities_matterId_occurredAt_idx" ON "matter_activities"("matterId","occurredAt");
CREATE INDEX "matter_activities_authorId_occurredAt_idx" ON "matter_activities"("authorId","occurredAt");
CREATE INDEX "matter_documents_matterId_documentType_createdAt_idx" ON "matter_documents"("matterId","documentType","createdAt");
CREATE INDEX "matter_documents_uploadedById_createdAt_idx" ON "matter_documents"("uploadedById","createdAt");

ALTER TABLE "diary_events" ADD CONSTRAINT "diary_events_matterId_fkey" FOREIGN KEY ("matterId") REFERENCES "matters"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "diary_events" ADD CONSTRAINT "diary_events_courtId_fkey" FOREIGN KEY ("courtId") REFERENCES "courts"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "diary_events" ADD CONSTRAINT "diary_events_judgeId_fkey" FOREIGN KEY ("judgeId") REFERENCES "judges"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "diary_events" ADD CONSTRAINT "diary_events_assignedStaffId_fkey" FOREIGN KEY ("assignedStaffId") REFERENCES "legal_staff"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "diary_events" ADD CONSTRAINT "diary_events_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "admin_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "matter_tasks" ADD CONSTRAINT "matter_tasks_matterId_fkey" FOREIGN KEY ("matterId") REFERENCES "matters"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "matter_tasks" ADD CONSTRAINT "matter_tasks_assignedStaffId_fkey" FOREIGN KEY ("assignedStaffId") REFERENCES "legal_staff"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "matter_tasks" ADD CONSTRAINT "matter_tasks_assignedAdminId_fkey" FOREIGN KEY ("assignedAdminId") REFERENCES "admin_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "matter_tasks" ADD CONSTRAINT "matter_tasks_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "admin_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "matter_activities" ADD CONSTRAINT "matter_activities_matterId_fkey" FOREIGN KEY ("matterId") REFERENCES "matters"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "matter_activities" ADD CONSTRAINT "matter_activities_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "admin_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "matter_documents" ADD CONSTRAINT "matter_documents_matterId_fkey" FOREIGN KEY ("matterId") REFERENCES "matters"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "matter_documents" ADD CONSTRAINT "matter_documents_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "admin_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
