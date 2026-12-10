-- V4.3 item 14: administration of verification sources. Additive: new nullable/defaulted columns; the status check only widens (PENDING).
-- A source with no approved method attests nothing (default '{}'), so rows created before this migration fail closed.

ALTER TABLE "EmpiVerifierSource"
  ADD COLUMN "ownerRef" TEXT,
  ADD COLUMN "allowedMethods" TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN "holderBindingAllowed" BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN "createdBy" TEXT,
  ADD COLUMN "approvedBy" TEXT,
  ADD COLUMN "approvedAt" TEXT,
  ADD COLUMN "disabledBy" TEXT,
  ADD COLUMN "disabledAt" TEXT,
  ADD COLUMN "disableReason" TEXT;

ALTER TABLE "EmpiVerifierSource" DROP CONSTRAINT "EmpiVerifierSource_status";
ALTER TABLE "EmpiVerifierSource" ADD CONSTRAINT "EmpiVerifierSource_status" CHECK ("status" IN ('PENDING','ACTIVE','DISABLED'));
ALTER TABLE "EmpiVerifierSource" ADD CONSTRAINT "EmpiVerifierSource_maker_checker" CHECK ("approvedBy" IS NULL OR "approvedBy" IS DISTINCT FROM "createdBy");

-- Opaque reference of the verification record behind a piece of evidence (never a raw document number).
ALTER TABLE "EmpiEvidence" ADD COLUMN "evidenceRef" TEXT;
CREATE INDEX "EmpiEvidence_source_ref_idx" ON "EmpiEvidence"("sourceRef","evidenceRef");
