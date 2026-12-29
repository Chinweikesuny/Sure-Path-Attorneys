CREATE TYPE "LegalStaffRole" AS ENUM (
    'MANAGING_PARTNER',
    'PARTNER',
    'SENIOR_ASSOCIATE',
    'ASSOCIATE',
    'JUNIOR_ASSOCIATE',
    'TRAINEE',
    'PARALEGAL',
    'LEGAL_SECRETARY',
    'ADMINISTRATIVE',
    'FINANCE',
    'OTHER'
);

CREATE TYPE "StaffStatus" AS ENUM ('ACTIVE', 'ON_LEAVE', 'INACTIVE');

CREATE TYPE "MatterType" AS ENUM (
    'LITIGATION',
    'ARBITRATION',
    'MEDIATION',
    'TRANSACTIONAL',
    'ADVISORY',
    'REGULATORY',
    'OTHER'
);

CREATE TABLE "legal_staff" (
    "id" TEXT NOT NULL,
    "staffCode" TEXT,
    "firstName" TEXT NOT NULL,
    "lastName" TEXT NOT NULL,
    "otherNames" TEXT,
    "workEmail" TEXT,
    "workPhone" TEXT,
    "jobTitle" TEXT NOT NULL,
    "role" "LegalStaffRole" NOT NULL,
    "status" "StaffStatus" NOT NULL DEFAULT 'ACTIVE',
    "dateJoined" TIMESTAMP(3),
    "dateExited" TIMESTAMP(3),
    "officeLocation" TEXT,
    "notes" TEXT,
    "adminUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "legal_staff_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "matters"
    ADD COLUMN "matterType" "MatterType" NOT NULL DEFAULT 'LITIGATION',
    ADD COLUMN "suitNumber" TEXT,
    ADD COLUMN "filingDate" TIMESTAMP(3),
    ADD COLUMN "limitationDate" TIMESTAMP(3),
    ADD COLUMN "opposingCounsel" TEXT;

CREATE UNIQUE INDEX "legal_staff_staffCode_key" ON "legal_staff"("staffCode");
CREATE UNIQUE INDEX "legal_staff_workEmail_key" ON "legal_staff"("workEmail");
CREATE UNIQUE INDEX "legal_staff_adminUserId_key" ON "legal_staff"("adminUserId");
CREATE INDEX "legal_staff_lastName_firstName_idx" ON "legal_staff"("lastName", "firstName");
CREATE INDEX "legal_staff_role_status_idx" ON "legal_staff"("role", "status");
CREATE INDEX "matters_courtId_suitNumber_idx" ON "matters"("courtId", "suitNumber");
CREATE INDEX "matters_matterType_status_idx" ON "matters"("matterType", "status");

ALTER TABLE "legal_staff"
    ADD CONSTRAINT "legal_staff_adminUserId_fkey"
    FOREIGN KEY ("adminUserId") REFERENCES "admin_users"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
