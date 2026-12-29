CREATE TYPE "LegalStaffRole" AS ENUM ('MANAGING_PARTNER','PARTNER','SENIOR_ASSOCIATE','ASSOCIATE','JUNIOR_ASSOCIATE','TRAINEE','PARALEGAL','LEGAL_SECRETARY','ADMINISTRATIVE','FINANCE','OTHER');
CREATE TYPE "StaffStatus" AS ENUM ('ACTIVE','ON_LEAVE','INACTIVE');
CREATE TYPE "MatterType" AS ENUM ('LITIGATION','ARBITRATION','MEDIATION','TRANSACTIONAL','ADVISORY','REGULATORY','OTHER');
CREATE TYPE "MatterStatus" AS ENUM ('INTAKE','ACTIVE','ON_HOLD','CONCLUDED','ARCHIVED');
CREATE TYPE "MatterPartyRole" AS ENUM ('CLIENT','CLAIMANT','APPLICANT','PLAINTIFF','DEFENDANT','RESPONDENT','PETITIONER','APPELLANT','INTERESTED_PARTY','OTHER');

CREATE TABLE "legal_staff" (
  "id" TEXT NOT NULL, "staffCode" TEXT, "firstName" TEXT NOT NULL, "lastName" TEXT NOT NULL,
  "otherNames" TEXT, "workEmail" TEXT, "workPhone" TEXT, "jobTitle" TEXT NOT NULL,
  "role" "LegalStaffRole" NOT NULL, "status" "StaffStatus" NOT NULL DEFAULT 'ACTIVE',
  "dateJoined" TIMESTAMP(3), "dateExited" TIMESTAMP(3), "officeLocation" TEXT, "notes" TEXT,
  "adminUserId" TEXT, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "legal_staff_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "clients" (
  "id" TEXT NOT NULL, "clientCode" TEXT, "clientType" TEXT NOT NULL DEFAULT 'INDIVIDUAL',
  "name" TEXT NOT NULL, "organisation" TEXT, "email" TEXT, "phone" TEXT, "alternatePhone" TEXT,
  "address" TEXT, "contactPerson" TEXT, "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "clients_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "courts" (
  "id" TEXT NOT NULL, "name" TEXT NOT NULL, "level" TEXT, "division" TEXT, "city" TEXT, "state" TEXT,
  "country" TEXT NOT NULL DEFAULT 'Nigeria', "address" TEXT, "registryPhone" TEXT, "registryEmail" TEXT,
  "notes" TEXT, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "courts_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "judges" (
  "id" TEXT NOT NULL, "fullName" TEXT NOT NULL, "title" TEXT, "courtId" TEXT, "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "judges_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "matters" (
  "id" TEXT NOT NULL, "referenceNumber" TEXT NOT NULL, "title" TEXT NOT NULL,
  "matterType" "MatterType" NOT NULL, "status" "MatterStatus" NOT NULL DEFAULT 'INTAKE',
  "description" TEXT, "areaOfLaw" TEXT, "clientId" TEXT, "courtId" TEXT, "judgeId" TEXT,
  "suitNumber" TEXT, "filingDate" TIMESTAMP(3), "dateOpened" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "dateConcluded" TIMESTAMP(3), "limitationDate" TIMESTAMP(3), "originatingRegistry" TEXT,
  "opposingCounsel" TEXT, "opposingPartySummary" TEXT, "outcome" TEXT, "archivedAt" TIMESTAMP(3),
  "createdById" TEXT, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "matters_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "matter_assignments" (
  "id" TEXT NOT NULL, "matterId" TEXT NOT NULL, "staffId" TEXT NOT NULL,
  "isLead" BOOLEAN NOT NULL DEFAULT false, "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "assignmentNote" TEXT, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "matter_assignments_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "matter_parties" (
  "id" TEXT NOT NULL, "matterId" TEXT NOT NULL, "name" TEXT NOT NULL,
  "role" "MatterPartyRole" NOT NULL, "counselName" TEXT, "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "matter_parties_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "legal_staff_staffCode_key" ON "legal_staff"("staffCode");
CREATE UNIQUE INDEX "legal_staff_workEmail_key" ON "legal_staff"("workEmail");
CREATE UNIQUE INDEX "legal_staff_adminUserId_key" ON "legal_staff"("adminUserId");
CREATE INDEX "legal_staff_lastName_firstName_idx" ON "legal_staff"("lastName","firstName");
CREATE INDEX "legal_staff_role_status_idx" ON "legal_staff"("role","status");
CREATE UNIQUE INDEX "clients_clientCode_key" ON "clients"("clientCode");
CREATE INDEX "clients_name_idx" ON "clients"("name");
CREATE INDEX "clients_email_idx" ON "clients"("email");
CREATE UNIQUE INDEX "courts_name_division_city_state_key" ON "courts"("name","division","city","state");
CREATE INDEX "courts_state_city_idx" ON "courts"("state","city");
CREATE INDEX "judges_fullName_idx" ON "judges"("fullName");
CREATE INDEX "judges_courtId_idx" ON "judges"("courtId");
CREATE UNIQUE INDEX "matters_referenceNumber_key" ON "matters"("referenceNumber");
CREATE INDEX "matters_status_updatedAt_idx" ON "matters"("status","updatedAt");
CREATE INDEX "matters_matterType_status_idx" ON "matters"("matterType","status");
CREATE INDEX "matters_clientId_idx" ON "matters"("clientId");
CREATE INDEX "matters_courtId_suitNumber_idx" ON "matters"("courtId","suitNumber");
CREATE INDEX "matters_dateOpened_idx" ON "matters"("dateOpened");
CREATE UNIQUE INDEX "matter_assignments_matterId_staffId_key" ON "matter_assignments"("matterId","staffId");
CREATE INDEX "matter_assignments_staffId_assignedAt_idx" ON "matter_assignments"("staffId","assignedAt");
CREATE INDEX "matter_parties_matterId_role_idx" ON "matter_parties"("matterId","role");
CREATE INDEX "matter_parties_name_idx" ON "matter_parties"("name");

ALTER TABLE "legal_staff" ADD CONSTRAINT "legal_staff_adminUserId_fkey" FOREIGN KEY ("adminUserId") REFERENCES "admin_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "judges" ADD CONSTRAINT "judges_courtId_fkey" FOREIGN KEY ("courtId") REFERENCES "courts"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "matters" ADD CONSTRAINT "matters_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "clients"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "matters" ADD CONSTRAINT "matters_courtId_fkey" FOREIGN KEY ("courtId") REFERENCES "courts"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "matters" ADD CONSTRAINT "matters_judgeId_fkey" FOREIGN KEY ("judgeId") REFERENCES "judges"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "matters" ADD CONSTRAINT "matters_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "admin_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "matter_assignments" ADD CONSTRAINT "matter_assignments_matterId_fkey" FOREIGN KEY ("matterId") REFERENCES "matters"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "matter_assignments" ADD CONSTRAINT "matter_assignments_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "legal_staff"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "matter_parties" ADD CONSTRAINT "matter_parties_matterId_fkey" FOREIGN KEY ("matterId") REFERENCES "matters"("id") ON DELETE CASCADE ON UPDATE CASCADE;
