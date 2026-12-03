-- G-XP-01 2c-A: an imaging facility is linked ONCE (at partner onboarding) to the Kiorly Radiology registration that runs it, with that centre's organisation id
-- (the patient pseudonym key). The HTTP imaging adapter routes only through links. Additive.
CREATE TABLE "ImagingFacilityLink" (
  "id" TEXT NOT NULL, "facilityId" TEXT NOT NULL, "registrationId" TEXT NOT NULL, "radiologyOrgId" TEXT NOT NULL,
  "linkedBy" TEXT NOT NULL, "note" TEXT, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ImagingFacilityLink_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ImagingFacilityLink_facilityId_key" ON "ImagingFacilityLink"("facilityId");
CREATE INDEX "ImagingFacilityLink_registrationId_idx" ON "ImagingFacilityLink"("registrationId");

-- The Issued referral envelope (encrypted) so the HTTP adapter can deliver it to the centre's inbox and send the consent token with the booking. Additive, nullable.
ALTER TABLE "ImagingReferral" ADD COLUMN "issuedEnvelopeEnc" TEXT;
