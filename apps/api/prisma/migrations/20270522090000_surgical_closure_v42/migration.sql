-- V4.2 Wave 1 item 7: append-only clinical evidence registry, facility resource registry with DB-level overlap refusal,
-- immutable quotation revisions, Kiorly Pay lifecycle ledger. Additive; surgical flags stay OFF.
CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE "SurgicalEvidenceVersion" (
  "id" TEXT NOT NULL, "caseId" TEXT NOT NULL, "version" INTEGER NOT NULL, "recordedBy" TEXT NOT NULL,
  "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "contentHash" TEXT NOT NULL, "dataJson" JSONB NOT NULL,
  CONSTRAINT "SurgicalEvidenceVersion_pkey" PRIMARY KEY ("id"));
CREATE UNIQUE INDEX "SurgicalEvidenceVersion_caseId_version_key" ON "SurgicalEvidenceVersion"("caseId", "version");
CREATE INDEX "SurgicalEvidenceVersion_recordedBy_idx" ON "SurgicalEvidenceVersion"("recordedBy");

CREATE TABLE "SurgicalEvidenceEvent" (
  "id" TEXT NOT NULL, "caseId" TEXT NOT NULL, "version" INTEGER NOT NULL, "kind" TEXT NOT NULL, "actorSub" TEXT NOT NULL,
  "identityVerified" BOOLEAN, "reason" TEXT, "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SurgicalEvidenceEvent_pkey" PRIMARY KEY ("id"));
CREATE INDEX "SurgicalEvidenceEvent_caseId_version_idx" ON "SurgicalEvidenceEvent"("caseId", "version");

CREATE TABLE "SurgicalFacilityResource" (
  "id" TEXT NOT NULL, "facilityRef" TEXT NOT NULL, "resourceKey" TEXT NOT NULL, "kind" TEXT NOT NULL,
  "active" BOOLEAN NOT NULL DEFAULT true, "registeredBy" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "SurgicalFacilityResource_pkey" PRIMARY KEY ("id"));
CREATE UNIQUE INDEX "SurgicalFacilityResource_facilityRef_resourceKey_key" ON "SurgicalFacilityResource"("facilityRef", "resourceKey");

CREATE TABLE "SurgicalPaymentState" (
  "paymentId" TEXT NOT NULL, "caseId" TEXT NOT NULL, "state" TEXT NOT NULL, "refundedMinor" INTEGER NOT NULL DEFAULT 0,
  "amountMinor" INTEGER NOT NULL DEFAULT 0, "currency" TEXT NOT NULL, "note" TEXT, "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "SurgicalPaymentState_pkey" PRIMARY KEY ("paymentId"));
CREATE INDEX "SurgicalPaymentState_caseId_idx" ON "SurgicalPaymentState"("caseId");

CREATE TABLE "SurgicalPaymentEntry" (
  "id" TEXT NOT NULL, "entryKey" TEXT NOT NULL, "caseId" TEXT NOT NULL, "quotationId" TEXT NOT NULL, "paymentId" TEXT NOT NULL,
  "kind" TEXT NOT NULL, "amountMinor" INTEGER NOT NULL, "currency" TEXT NOT NULL, "allocationJson" JSONB NOT NULL,
  "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SurgicalPaymentEntry_pkey" PRIMARY KEY ("id"));
CREATE UNIQUE INDEX "SurgicalPaymentEntry_entryKey_key" ON "SurgicalPaymentEntry"("entryKey");
CREATE INDEX "SurgicalPaymentEntry_caseId_idx" ON "SurgicalPaymentEntry"("caseId");

CREATE OR REPLACE FUNCTION surgical_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION '% is append-only', TG_TABLE_NAME; END $$;
CREATE TRIGGER "SurgicalEvidenceVersion_append_only" BEFORE UPDATE OR DELETE ON "SurgicalEvidenceVersion" FOR EACH ROW EXECUTE FUNCTION surgical_append_only();
CREATE TRIGGER "SurgicalEvidenceEvent_append_only" BEFORE UPDATE OR DELETE ON "SurgicalEvidenceEvent" FOR EACH ROW EXECUTE FUNCTION surgical_append_only();
CREATE TRIGGER "SurgicalPaymentEntry_append_only" BEFORE UPDATE OR DELETE ON "SurgicalPaymentEntry" FOR EACH ROW EXECUTE FUNCTION surgical_append_only();

ALTER TABLE "SurgicalQuotation" ADD COLUMN "revision" INTEGER NOT NULL DEFAULT 1, ADD COLUMN "supersedesQuotationId" TEXT;
WITH n AS (SELECT "id", row_number() OVER (PARTITION BY "caseId" ORDER BY "createdAt", "id") AS r FROM "SurgicalQuotation")
UPDATE "SurgicalQuotation" q SET "revision" = n.r FROM n WHERE n."id" = q."id";
CREATE UNIQUE INDEX "SurgicalQuotation_caseId_revision_key" ON "SurgicalQuotation"("caseId", "revision");

CREATE OR REPLACE FUNCTION surgical_quotation_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD."frozen" THEN RAISE EXCEPTION 'issued quotation is immutable'; END IF;
    RETURN OLD;
  END IF;
  IF OLD."frozen" AND (NEW."frozen" IS DISTINCT FROM OLD."frozen" OR NEW."quotationId" IS DISTINCT FROM OLD."quotationId" OR NEW."caseId" IS DISTINCT FROM OLD."caseId"
     OR NEW."templateId" IS DISTINCT FROM OLD."templateId" OR NEW."templateVersion" IS DISTINCT FROM OLD."templateVersion" OR NEW."currency" IS DISTINCT FROM OLD."currency"
     OR NEW."patientPayableMinor" IS DISTINCT FROM OLD."patientPayableMinor" OR NEW."depositRequiredMinor" IS DISTINCT FROM OLD."depositRequiredMinor"
     OR NEW."linesJson" IS DISTINCT FROM OLD."linesJson" OR NEW."validUntil" IS DISTINCT FROM OLD."validUntil" OR NEW."quoteHash" IS DISTINCT FROM OLD."quoteHash"
     OR NEW."revision" IS DISTINCT FROM OLD."revision" OR NEW."supersedesQuotationId" IS DISTINCT FROM OLD."supersedesQuotationId"
     OR NEW."medicalApprovalBy" IS DISTINCT FROM OLD."medicalApprovalBy" OR NEW."issuedAt" IS DISTINCT FROM OLD."issuedAt" OR NEW."issuedBySub" IS DISTINCT FROM OLD."issuedBySub")
  THEN RAISE EXCEPTION 'issued quotation content is immutable'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "SurgicalQuotation_immutable" BEFORE UPDATE OR DELETE ON "SurgicalQuotation" FOR EACH ROW EXECUTE FUNCTION surgical_quotation_immutable();

UPDATE "SurgicalFacilityHold" SET "status" = 'EXPIRED' WHERE "status" = 'HOLD' AND "expiresAt" <= CURRENT_TIMESTAMP;
ALTER TABLE "SurgicalFacilityHold" ADD CONSTRAINT "SurgicalFacilityHold_no_overlap"
  EXCLUDE USING gist ("facilityRef" WITH =, "resourceKey" WITH =, tsrange("startsAt", "endsAt") WITH &&) WHERE ("status" IN ('HOLD', 'CONFIRMED'));
