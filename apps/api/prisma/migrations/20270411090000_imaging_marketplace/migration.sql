-- Imaging marketplace (R-P0-10): facility verification, maker-checker, referrals (contracts 1.19.0), bookings.
CREATE TABLE "ImagingFacilityRecord" (
    "id" TEXT NOT NULL,
    "facilityId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameAr" TEXT,
    "governorate" TEXT,
    "area" TEXT,
    "modalities" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "verification" TEXT NOT NULL DEFAULT 'NOT_VERIFIED',
    "licenceNo" TEXT,
    "licenceValidUntil" TIMESTAMP(3),
    "radiationLicenceNo" TEXT,
    "radiationLicenceValidUntil" TIMESTAMP(3),
    "verifiedAt" TIMESTAMP(3),
    "source" TEXT NOT NULL DEFAULT 'RADIOLOGY_SYNC',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ImagingFacilityRecord_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ImagingFacilityRecord_facilityId_key" ON "ImagingFacilityRecord"("facilityId");
CREATE INDEX "ImagingFacilityRecord_verification_idx" ON "ImagingFacilityRecord"("verification");

CREATE TABLE "ImagingFacilityDecisionRequest" (
    "id" TEXT NOT NULL,
    "facilityId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "note" TEXT,
    "proposedBy" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "decidedBy" TEXT,
    "decidedAt" TIMESTAMP(3),
    "outcome" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ImagingFacilityDecisionRequest_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "ImagingFacilityDecisionRequest_facilityId_status_idx" ON "ImagingFacilityDecisionRequest"("facilityId", "status");

CREATE TABLE "ImagingReferral" (
    "id" TEXT NOT NULL,
    "referralId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "sub" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "modality" TEXT NOT NULL,
    "priority" TEXT NOT NULL DEFAULT 'ROUTINE',
    "digestSha256" TEXT NOT NULL,
    "trustLevel" TEXT NOT NULL DEFAULT 'PLATFORM_ATTESTED',
    "status" TEXT NOT NULL DEFAULT 'ISSUED',
    "supersededBy" TEXT,
    "cancelReason" TEXT,
    "validUntil" TIMESTAMP(3) NOT NULL,
    "issuedAt" TIMESTAMP(3) NOT NULL,
    "bookingId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ImagingReferral_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ImagingReferral_referralId_version_key" ON "ImagingReferral"("referralId", "version");
CREATE INDEX "ImagingReferral_sub_status_idx" ON "ImagingReferral"("sub", "status");

CREATE TABLE "ImagingBooking" (
    "id" TEXT NOT NULL,
    "sub" TEXT NOT NULL,
    "facilityId" TEXT NOT NULL,
    "serviceId" TEXT NOT NULL,
    "modality" TEXT NOT NULL,
    "referralId" TEXT NOT NULL,
    "referralVersion" INTEGER NOT NULL,
    "slotStartsAt" TIMESTAMP(3) NOT NULL,
    "slotEndsAt" TIMESTAMP(3) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'CONFIRMED',
    "cancelReason" TEXT,
    "partnerRef" TEXT,
    "switches" JSONB NOT NULL,
    "reportId" TEXT,
    "reportHash" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ImagingBooking_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "ImagingBooking_sub_status_idx" ON "ImagingBooking"("sub", "status");
CREATE INDEX "ImagingBooking_referralId_idx" ON "ImagingBooking"("referralId");
