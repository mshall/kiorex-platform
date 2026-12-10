-- Professional OS (identity waves 4 and 5): universal practitioner calendar, links, profiles, earnings. Additive only.
CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE "ProfessionalCalendarEntry" (
  "id" TEXT NOT NULL, "practitionerId" TEXT NOT NULL, "source" TEXT NOT NULL, "sourceRef" TEXT NOT NULL, "category" TEXT NOT NULL,
  "orgRef" TEXT, "facilityId" TEXT, "startsAt" TIMESTAMP(3) NOT NULL, "endsAt" TIMESTAMP(3) NOT NULL, "blockedFrom" TIMESTAMP(3) NOT NULL, "blockedTo" TIMESTAMP(3) NOT NULL,
  "state" TEXT NOT NULL DEFAULT 'HELD', "enforced" BOOLEAN NOT NULL DEFAULT true, "holdExpiresAt" TIMESTAMP(3), "privateTitle" TEXT, "createdBy" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ProfessionalCalendarEntry_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ProfessionalCalendarEntry_window" CHECK ("blockedFrom" <= "startsAt" AND "startsAt" < "endsAt" AND "endsAt" <= "blockedTo")
);
CREATE UNIQUE INDEX "ProfessionalCalendarEntry_source_sourceRef_key" ON "ProfessionalCalendarEntry"("source", "sourceRef");
CREATE INDEX "ProfessionalCalendarEntry_practitionerId_blockedFrom_idx" ON "ProfessionalCalendarEntry"("practitionerId", "blockedFrom");
CREATE INDEX "ProfessionalCalendarEntry_facilityId_blockedFrom_idx" ON "ProfessionalCalendarEntry"("facilityId", "blockedFrom");
-- The last line of defence against double booking: no two enforced active rows of one practitioner may overlap, whatever wrote them.
ALTER TABLE "ProfessionalCalendarEntry" ADD CONSTRAINT "ProfessionalCalendarEntry_no_overlap"
  EXCLUDE USING gist ("practitionerId" WITH =, tsrange("blockedFrom", "blockedTo", '[)') WITH &&) WHERE ("enforced" AND "state" IN ('HELD', 'CONFIRMED'));

CREATE TABLE "ProfessionalWorkingHours" (
  "id" TEXT NOT NULL, "practitionerId" TEXT NOT NULL, "facilityId" TEXT, "weekday" INTEGER NOT NULL, "startMinute" INTEGER NOT NULL, "endMinute" INTEGER NOT NULL, "timezone" TEXT NOT NULL,
  CONSTRAINT "ProfessionalWorkingHours_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "ProfessionalWorkingHours_practitionerId_idx" ON "ProfessionalWorkingHours"("practitionerId");

CREATE TABLE "ProfessionalLink" (
  "id" TEXT NOT NULL, "practitionerId" TEXT NOT NULL, "product" TEXT NOT NULL, "orgRef" TEXT NOT NULL DEFAULT '', "externalRef" TEXT NOT NULL,
  "requiresSync" BOOLEAN NOT NULL DEFAULT false, "lastSyncAt" TIMESTAMP(3), "createdBy" TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ProfessionalLink_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ProfessionalLink_product_orgRef_externalRef_key" ON "ProfessionalLink"("product", "orgRef", "externalRef");
CREATE INDEX "ProfessionalLink_practitionerId_idx" ON "ProfessionalLink"("practitionerId");

CREATE TABLE "ProfessionalProfile" (
  "practitionerId" TEXT NOT NULL, "published" BOOLEAN NOT NULL DEFAULT false, "bioEn" TEXT, "bioAr" TEXT, "languages" TEXT[] DEFAULT ARRAY[]::TEXT[], "consultationTypes" TEXT[] DEFAULT ARRAY[]::TEXT[],
  "showAffiliations" BOOLEAN NOT NULL DEFAULT true, "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ProfessionalProfile_pkey" PRIMARY KEY ("practitionerId")
);

CREATE TABLE "ProfessionalEarning" (
  "id" TEXT NOT NULL, "practitionerId" TEXT NOT NULL, "orgRef" TEXT NOT NULL, "source" TEXT NOT NULL, "sourceRef" TEXT NOT NULL, "kind" TEXT NOT NULL,
  "amountMinor" INTEGER NOT NULL, "currency" TEXT NOT NULL, "status" TEXT NOT NULL DEFAULT 'EXPECTED', "occurredAt" TIMESTAMP(3) NOT NULL, "settledAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ProfessionalEarning_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ProfessionalEarning_source_sourceRef_kind_key" ON "ProfessionalEarning"("source", "sourceRef", "kind");
CREATE INDEX "ProfessionalEarning_practitionerId_occurredAt_idx" ON "ProfessionalEarning"("practitionerId", "occurredAt");
CREATE INDEX "ProfessionalEarning_orgRef_occurredAt_idx" ON "ProfessionalEarning"("orgRef", "occurredAt");

CREATE TABLE "ProfessionalFinanceGrant" (
  "sub" TEXT NOT NULL, "orgRef" TEXT NOT NULL, "grantedBy" TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ProfessionalFinanceGrant_pkey" PRIMARY KEY ("sub", "orgRef")
);
