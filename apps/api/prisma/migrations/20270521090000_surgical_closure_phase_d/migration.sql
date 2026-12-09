-- V4.1 Phase D (Surgical Care closure). Additive only. Flags remain launch-locked OFF.
ALTER TABLE "SurgicalProcedure" ADD COLUMN "draftedBy" TEXT;
ALTER TABLE "SurgicalCase" ADD COLUMN "clinicalEvidenceJson" JSONB NOT NULL DEFAULT '{}';
ALTER TABLE "SurgicalCase" ADD COLUMN "clinicalConsentJson" JSONB NOT NULL DEFAULT '{}';
ALTER TABLE "SurgicalCase" ADD COLUMN "legacyUnverifiedJson" JSONB NOT NULL DEFAULT '{}';
ALTER TABLE "SurgicalQuotation" ADD COLUMN "quoteHash" TEXT;
ALTER TABLE "SurgicalQuotation" ADD COLUMN "issuedBySub" TEXT;
ALTER TABLE "SurgicalQuotation" ADD COLUMN "acceptedBySub" TEXT;
ALTER TABLE "SurgicalQuotation" ADD COLUMN "acceptedAs" TEXT;
ALTER TABLE "SurgicalQuotation" ADD COLUMN "acceptedHash" TEXT;
ALTER TABLE "SurgicalQuotation" ADD COLUMN "expiredAt" TIMESTAMP(3);
ALTER TABLE "SurgicalPackageTemplate" ADD COLUMN "createdBy" TEXT;
ALTER TABLE "SurgicalPackageTemplate" ADD COLUMN "publishedBy" TEXT;
ALTER TABLE "SurgicalTravelReservation" ADD COLUMN "startsAt" TIMESTAMP(3);
ALTER TABLE "SurgicalTravelReservation" ADD COLUMN "endsAt" TIMESTAMP(3);
ALTER TABLE "SurgicalTravelReservation" ADD COLUMN "createdBy" TEXT;

CREATE TABLE "SurgicalActorScope" (
  "id" TEXT NOT NULL, "sub" TEXT NOT NULL, "kind" TEXT NOT NULL, "ref" TEXT NOT NULL,
  "active" BOOLEAN NOT NULL DEFAULT true, "grantedBy" TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SurgicalActorScope_pkey" PRIMARY KEY ("id"));
CREATE UNIQUE INDEX "SurgicalActorScope_sub_kind_ref_key" ON "SurgicalActorScope"("sub", "kind", "ref");
CREATE INDEX "SurgicalActorScope_kind_ref_idx" ON "SurgicalActorScope"("kind", "ref");

CREATE TABLE "SurgicalCaseRepresentative" (
  "id" TEXT NOT NULL, "caseId" TEXT NOT NULL, "sub" TEXT NOT NULL, "role" TEXT NOT NULL, "scopes" TEXT[] DEFAULT ARRAY[]::TEXT[],
  "validUntil" TIMESTAMP(3), "active" BOOLEAN NOT NULL DEFAULT true, "verifiedBy" TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SurgicalCaseRepresentative_pkey" PRIMARY KEY ("id"));
CREATE UNIQUE INDEX "SurgicalCaseRepresentative_caseId_sub_key" ON "SurgicalCaseRepresentative"("caseId", "sub");
CREATE INDEX "SurgicalCaseRepresentative_sub_idx" ON "SurgicalCaseRepresentative"("sub");

CREATE TABLE "SurgicalFacilityHold" (
  "id" TEXT NOT NULL, "caseId" TEXT NOT NULL, "facilityRef" TEXT NOT NULL, "resourceKey" TEXT NOT NULL,
  "startsAt" TIMESTAMP(3) NOT NULL, "endsAt" TIMESTAMP(3) NOT NULL, "expiresAt" TIMESTAMP(3) NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'HOLD', "version" INTEGER NOT NULL DEFAULT 1, "createdBy" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "SurgicalFacilityHold_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "SurgicalFacilityHold_interval_chk" CHECK ("endsAt" > "startsAt"));
CREATE INDEX "SurgicalFacilityHold_facilityRef_resourceKey_status_idx" ON "SurgicalFacilityHold"("facilityRef", "resourceKey", "status");
CREATE INDEX "SurgicalFacilityHold_caseId_status_idx" ON "SurgicalFacilityHold"("caseId", "status");
-- at most one live (HOLD/CONFIRMED) row per case
CREATE UNIQUE INDEX "SurgicalFacilityHold_one_live_per_case" ON "SurgicalFacilityHold"("caseId") WHERE "status" IN ('HOLD', 'CONFIRMED');

CREATE TABLE "SurgicalPaymentReceipt" (
  "id" TEXT NOT NULL, "paymentId" TEXT NOT NULL, "caseId" TEXT NOT NULL, "quotationId" TEXT NOT NULL,
  "amountMinor" INTEGER NOT NULL, "currency" TEXT NOT NULL, "source" TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SurgicalPaymentReceipt_pkey" PRIMARY KEY ("id"));
CREATE UNIQUE INDEX "SurgicalPaymentReceipt_paymentId_key" ON "SurgicalPaymentReceipt"("paymentId");
CREATE INDEX "SurgicalPaymentReceipt_caseId_idx" ON "SurgicalPaymentReceipt"("caseId");

-- Legacy remediation: self-reported readiness evidence and body-written hold/fixture keys inside patient intake are moved aside, flagged unverified, never promoted.
UPDATE "SurgicalCase"
   SET "legacyUnverifiedJson" = jsonb_strip_nulls(jsonb_build_object(
         'readinessEvidence', "intakeJson"->'readinessEvidence',
         'facilityHoldExpiresAt', "intakeJson"->'facilityHoldExpiresAt',
         'facilityResourceKey', "intakeJson"->'facilityResourceKey',
         'fixturePaymentRefs', "intakeJson"->'fixturePaymentRefs',
         'quotationAcceptedBy', "intakeJson"->'quotationAcceptedBy',
         'quotationAcceptedAt', "intakeJson"->'quotationAcceptedAt',
         'migratedAt', to_char(now(), 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))),
       "intakeJson" = "intakeJson" - 'readinessEvidence' - 'facilityHoldExpiresAt' - 'facilityResourceKey' - 'fixturePaymentRefs' - 'quotationAcceptedBy' - 'quotationAcceptedAt'
 WHERE "intakeJson" ?| ARRAY['readinessEvidence','facilityHoldExpiresAt','facilityResourceKey','fixturePaymentRefs','quotationAcceptedBy','quotationAcceptedAt'];
-- A legacy intake-based facility HOLD has no interval: it is released (EXPIRED), never carried as availability.
UPDATE "SurgicalCase" SET "domainStates" = jsonb_set("domainStates", '{facilityReservation}', '"EXPIRED"')
 WHERE "domainStates"->>'facilityReservation' = 'HOLD';
