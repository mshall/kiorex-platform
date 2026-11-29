-- Diagnostics and Diagnostic Wallet (ADR-100..104). Additive only: nullable columns / defaulted columns / new tables.
ALTER TABLE "SharedRecord" ADD COLUMN "verifyStatus" TEXT, ADD COLUMN "verifyRef" TEXT, ADD COLUMN "reportVersion" INTEGER, ADD COLUMN "withdrawnAt" TIMESTAMP(3), ADD COLUMN "withdrawnReason" TEXT;
ALTER TABLE "LabBooking" ADD COLUMN "origin" TEXT NOT NULL DEFAULT 'MARKETPLACE', ADD COLUMN "labOrderId" TEXT, ADD COLUMN "performingLabId" TEXT;
CREATE INDEX "LabBooking_labOrderId_idx" ON "LabBooking"("labOrderId");

CREATE TABLE "LabFacilityRecord" (
  "id" TEXT NOT NULL, "labId" TEXT NOT NULL, "registrationId" TEXT, "name" TEXT, "branches" JSONB, "lat" DOUBLE PRECISION, "lng" DOUBLE PRECISION, "hours" JSONB,
  "homeCollection" BOOLEAN NOT NULL DEFAULT false, "verification" TEXT NOT NULL DEFAULT 'NOT_VERIFIED', "licenceNo" TEXT, "accreditationBody" TEXT, "accreditationScope" JSONB,
  "accreditationValidUntil" TIMESTAMP(3), "verifiedAt" TIMESTAMP(3), "source" TEXT NOT NULL DEFAULT 'LAB_VERIFICATION_FEED', "sourceEventId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "LabFacilityRecord_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "LabFacilityRecord_labId_key" ON "LabFacilityRecord"("labId");
CREATE INDEX "LabFacilityRecord_verification_idx" ON "LabFacilityRecord"("verification");

CREATE TABLE "LabOrder" (
  "id" TEXT NOT NULL, "labOrderId" TEXT NOT NULL, "version" INTEGER NOT NULL, "sub" TEXT NOT NULL, "dependantId" TEXT, "issuerKind" TEXT NOT NULL, "clinicId" TEXT NOT NULL,
  "bookingId" TEXT, "providerId" TEXT, "priority" TEXT NOT NULL DEFAULT 'ROUTINE', "collectionType" TEXT NOT NULL DEFAULT 'EITHER', "tests" JSONB NOT NULL, "clinicalInfoEnc" TEXT,
  "prescriber" JSONB, "digestSha256" TEXT NOT NULL, "trustLevel" TEXT NOT NULL DEFAULT 'PLATFORM_ATTESTED', "status" TEXT NOT NULL DEFAULT 'ISSUED', "supersededBy" TEXT, "cancelReason" TEXT,
  "validUntil" TIMESTAMP(3), "issuedAt" TIMESTAMP(3) NOT NULL, "labBookingId" TEXT, "externalSource" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "LabOrder_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "LabOrder_labOrderId_version_key" ON "LabOrder"("labOrderId", "version");
CREATE INDEX "LabOrder_sub_status_idx" ON "LabOrder"("sub", "status");
CREATE INDEX "LabOrder_bookingId_idx" ON "LabOrder"("bookingId");

CREATE TABLE "WalletCaregiver" (
  "id" TEXT NOT NULL, "ownerSub" TEXT NOT NULL, "caregiverSub" TEXT NOT NULL, "scope" TEXT NOT NULL DEFAULT 'READ', "expiresAt" TIMESTAMP(3) NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'ACTIVE', "revokedAt" TIMESTAMP(3), "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "WalletCaregiver_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "WalletCaregiver_ownerSub_status_idx" ON "WalletCaregiver"("ownerSub", "status");
CREATE INDEX "WalletCaregiver_caregiverSub_status_idx" ON "WalletCaregiver"("caregiverSub", "status");

CREATE TABLE "WalletShare" (
  "id" TEXT NOT NULL, "ownerSub" TEXT NOT NULL, "dependantId" TEXT, "recordIds" JSONB NOT NULL, "tokenHash" TEXT NOT NULL, "label" TEXT, "expiresAt" TIMESTAMP(3) NOT NULL,
  "revokedAt" TIMESTAMP(3), "accessCount" INTEGER NOT NULL DEFAULT 0, "lastAccessAt" TIMESTAMP(3), "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "WalletShare_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "WalletShare_tokenHash_key" ON "WalletShare"("tokenHash");
CREATE INDEX "WalletShare_ownerSub_revokedAt_idx" ON "WalletShare"("ownerSub", "revokedAt");
