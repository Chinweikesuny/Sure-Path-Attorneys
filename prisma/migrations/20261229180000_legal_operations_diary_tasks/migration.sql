CREATE TYPE "DiaryEventType" AS ENUM (
    'HEARING',
    'MENTION',
    'RULING',
    'JUDGMENT',
    'FILING_DEADLINE',
    'MEETING',
    'CLIENT_CONFERENCE',
    'ARBITRATION_SESSION',
    'MEDIATION_SESSION',
    'OTHER'
);

CREATE TYPE "DiaryEventStatus" AS ENUM (
    'SCHEDULED',
    'COMPLETED',
    'ADJOURNED',
    'CANCELLED'
);

ALTER TABLE "calendar_events"
    ADD COLUMN "eventType" "DiaryEventType" NOT NULL DEFAULT 'OTHER',
    ADD COLUMN "status" "DiaryEventStatus" NOT NULL DEFAULT 'SCHEDULED',
    ADD COLUMN "courtroom" TEXT,
    ADD COLUMN "reminderAt" TIMESTAMP(3),
    ADD COLUMN "courtId" TEXT,
    ADD COLUMN "judgeId" TEXT,
    ADD COLUMN "assignedStaffId" TEXT;

CREATE INDEX "calendar_events_startAt_status_idx" ON "calendar_events"("startAt", "status");
CREATE INDEX "calendar_events_assignedStaffId_startAt_idx" ON "calendar_events"("assignedStaffId", "startAt");
CREATE INDEX "calendar_events_courtId_startAt_idx" ON "calendar_events"("courtId", "startAt");

ALTER TABLE "calendar_events"
    ADD CONSTRAINT "calendar_events_courtId_fkey"
    FOREIGN KEY ("courtId") REFERENCES "courts"("id")
    ON DELETE SET NULL ON UPDATE CASCADE,
    ADD CONSTRAINT "calendar_events_judgeId_fkey"
    FOREIGN KEY ("judgeId") REFERENCES "judges"("id")
    ON DELETE SET NULL ON UPDATE CASCADE,
    ADD CONSTRAINT "calendar_events_assignedStaffId_fkey"
    FOREIGN KEY ("assignedStaffId") REFERENCES "legal_staff"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
