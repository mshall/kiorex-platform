-- Surgical Care wave-2 close-out: partner portal isolation, second opinion link,
-- interpreter, Clinic Operation external ref, travel hold expiry.
-- Additive only. Flags remain launch-locked OFF.

ALTER TABLE "SurgicalCase" ADD COLUMN "orgRef" TEXT;
ALTER TABLE "SurgicalCase" ADD COLUMN "clinicOperationExternalRef" TEXT;
ALTER TABLE "SurgicalCase" ADD COLUMN "secondOpinionOfCaseId" TEXT;
ALTER TABLE "SurgicalCase" ADD COLUMN "interpreterLanguage" TEXT;
ALTER TABLE "SurgicalCase" ADD COLUMN "interpreterStatus" TEXT NOT NULL DEFAULT 'NONE';
ALTER TABLE "SurgicalCase" ADD COLUMN "dischargeCarePlanJson" JSONB NOT NULL DEFAULT '{}';

CREATE INDEX "SurgicalCase_orgRef_idx" ON "SurgicalCase"("orgRef");
CREATE INDEX "SurgicalCase_facilityRef_idx" ON "SurgicalCase"("facilityRef");
CREATE INDEX "SurgicalCase_secondOpinionOfCaseId_idx" ON "SurgicalCase"("secondOpinionOfCaseId");

ALTER TABLE "SurgicalTravelReservation" ADD COLUMN "resourceKey" TEXT;
ALTER TABLE "SurgicalTravelReservation" ADD COLUMN "holdExpiresAt" TIMESTAMP(3);

CREATE INDEX "SurgicalTravelReservation_partnerId_status_idx" ON "SurgicalTravelReservation"("partnerId", "status");
CREATE INDEX "SurgicalTravelReservation_resourceKey_status_idx" ON "SurgicalTravelReservation"("resourceKey", "status");
