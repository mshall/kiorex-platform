-- Professional OS round 2: facility limits, external calendars (mock), notices. Additive only.

-- AlterTable
ALTER TABLE "ProfessionalCalendarEntry" ADD COLUMN     "resourceKey" TEXT;

-- CreateTable
CREATE TABLE "ProfessionalFacilityHours" (
    "id" TEXT NOT NULL,
    "facilityId" TEXT NOT NULL,
    "weekday" INTEGER NOT NULL,
    "startMinute" INTEGER NOT NULL,
    "endMinute" INTEGER NOT NULL,
    "timezone" TEXT NOT NULL,

    CONSTRAINT "ProfessionalFacilityHours_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProfessionalResourceLimit" (
    "facilityId" TEXT NOT NULL,
    "resourceKey" TEXT NOT NULL,
    "capacity" INTEGER NOT NULL,

    CONSTRAINT "ProfessionalResourceLimit_pkey" PRIMARY KEY ("facilityId","resourceKey")
);

-- CreateTable
CREATE TABLE "ProfessionalOnCallLimit" (
    "facilityId" TEXT NOT NULL,
    "maxMinutesPer7d" INTEGER NOT NULL,
    "restAfterMinutes" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "ProfessionalOnCallLimit_pkey" PRIMARY KEY ("facilityId")
);

-- CreateTable
CREATE TABLE "ProfessionalExternalCalendar" (
    "id" TEXT NOT NULL,
    "practitionerId" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "fixture" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'CONNECTED',
    "lastSyncAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProfessionalExternalCalendar_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProfessionalNotice" (
    "id" TEXT NOT NULL,
    "practitionerId" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "sourceRef" TEXT NOT NULL,
    "orgRef" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "titleEn" TEXT NOT NULL,
    "titleAr" TEXT NOT NULL,
    "dueAt" TIMESTAMP(3),
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProfessionalNotice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProfessionalNoticeRead" (
    "sub" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "readAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProfessionalNoticeRead_pkey" PRIMARY KEY ("sub","key")
);

-- CreateIndex
CREATE INDEX "ProfessionalFacilityHours_facilityId_idx" ON "ProfessionalFacilityHours"("facilityId");

-- CreateIndex
CREATE INDEX "ProfessionalExternalCalendar_practitionerId_idx" ON "ProfessionalExternalCalendar"("practitionerId");

-- CreateIndex
CREATE INDEX "ProfessionalNotice_practitionerId_createdAt_idx" ON "ProfessionalNotice"("practitionerId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "ProfessionalNotice_source_sourceRef_key" ON "ProfessionalNotice"("source", "sourceRef");
