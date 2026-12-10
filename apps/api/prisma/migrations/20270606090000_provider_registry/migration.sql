-- Surgical V2 wave 1: canonical practitioner and facility registry, affiliations, procedure privileges. Additive only.
CREATE TABLE "RegistryPractitioner" (
  "id" TEXT NOT NULL, "accountSub" TEXT, "market" TEXT NOT NULL DEFAULT 'EG', "nameEn" TEXT NOT NULL, "nameAr" TEXT NOT NULL, "specialty" TEXT NOT NULL,
  "licenceAuthority" TEXT NOT NULL, "licenceNumber" TEXT NOT NULL, "licenceValidTo" TIMESTAMP(3), "status" TEXT NOT NULL DEFAULT 'DRAFT',
  "createdBy" TEXT NOT NULL, "verifiedBy" TEXT, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "RegistryPractitioner_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "RegistryPractitioner_accountSub_key" ON "RegistryPractitioner"("accountSub");
CREATE UNIQUE INDEX "RegistryPractitioner_market_licenceAuthority_licenceNumber_key" ON "RegistryPractitioner"("market", "licenceAuthority", "licenceNumber");

CREATE TABLE "RegistryFacility" (
  "id" TEXT NOT NULL, "parentId" TEXT, "market" TEXT NOT NULL DEFAULT 'EG', "kind" TEXT NOT NULL, "nameEn" TEXT NOT NULL, "nameAr" TEXT NOT NULL,
  "licenceAuthority" TEXT NOT NULL, "licenceNumber" TEXT NOT NULL, "licenceValidTo" TIMESTAMP(3), "procedureCapabilities" TEXT[] DEFAULT ARRAY[]::TEXT[],
  "status" TEXT NOT NULL DEFAULT 'DRAFT', "createdBy" TEXT NOT NULL, "verifiedBy" TEXT, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "RegistryFacility_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "RegistryFacility_market_licenceAuthority_licenceNumber_key" ON "RegistryFacility"("market", "licenceAuthority", "licenceNumber");

CREATE TABLE "RegistryAffiliation" (
  "id" TEXT NOT NULL, "practitionerId" TEXT NOT NULL, "facilityId" TEXT NOT NULL, "status" TEXT NOT NULL DEFAULT 'REQUESTED',
  "validFrom" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "validTo" TIMESTAMP(3), "requestedBy" TEXT NOT NULL, "decidedBy" TEXT, "reason" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "RegistryAffiliation_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "RegistryAffiliation_practitionerId_facilityId_idx" ON "RegistryAffiliation"("practitionerId", "facilityId");
CREATE UNIQUE INDEX "RegistryAffiliation_one_open" ON "RegistryAffiliation"("practitionerId", "facilityId") WHERE "status" IN ('REQUESTED', 'ACTIVE', 'SUSPENDED');

CREATE TABLE "RegistryPrivilege" (
  "id" TEXT NOT NULL, "affiliationId" TEXT NOT NULL, "procedureId" TEXT NOT NULL, "status" TEXT NOT NULL DEFAULT 'ACTIVE',
  "validFrom" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "validTo" TIMESTAMP(3), "grantedBy" TEXT NOT NULL, "evidenceRef" TEXT NOT NULL, "reason" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "RegistryPrivilege_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "RegistryPrivilege_affiliationId_procedureId_idx" ON "RegistryPrivilege"("affiliationId", "procedureId");
CREATE UNIQUE INDEX "RegistryPrivilege_one_open" ON "RegistryPrivilege"("affiliationId", "procedureId") WHERE "status" IN ('ACTIVE', 'SUSPENDED');
