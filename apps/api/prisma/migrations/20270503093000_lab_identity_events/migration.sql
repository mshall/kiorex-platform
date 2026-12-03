-- G-P1-07, Lab merges (3 Dec 2026; contracts 1.42.0; flag kiorex.lab_identity_events, launch-locked, OFF). Additive.
-- LabPatientMerge: a merge decided in a Lab registry (opaque Lab ids only), so a result that names the merged id resolves to the survivor.
CREATE TABLE "LabPatientMerge" (
  "id" TEXT NOT NULL, "registrationId" TEXT NOT NULL, "labOrgRef" TEXT NOT NULL, "survivorPatientId" TEXT NOT NULL, "mergedPatientId" TEXT NOT NULL,
  "mergeId" TEXT NOT NULL, "occurredAt" TIMESTAMP(3) NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "LabPatientMerge_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "LabPatientMerge_registrationId_mergedPatientId_key" ON "LabPatientMerge"("registrationId", "mergedPatientId");
CREATE INDEX "LabPatientMerge_registrationId_survivorPatientId_idx" ON "LabPatientMerge"("registrationId", "survivorPatientId");
-- LabResultHold: a lab result that names an account other than the one that placed the order. Nothing is stored for any account until ops decide.
-- payloadEnc (encrypted) is the result as received, kept only while HELD so a DELIVER can place it; cleared on any decision. The named reference is kept as a hash.
CREATE TABLE "LabResultHold" (
  "id" TEXT NOT NULL, "registrationId" TEXT NOT NULL, "labId" TEXT NOT NULL, "orderId" TEXT NOT NULL, "reportId" TEXT NOT NULL, "reportVersion" INTEGER NOT NULL,
  "kind" TEXT NOT NULL, "ownerSub" TEXT NOT NULL, "namedRefSha256" TEXT NOT NULL, "mergeId" TEXT, "reasonCode" TEXT NOT NULL DEFAULT 'ACCOUNT_MISMATCH',
  "status" TEXT NOT NULL DEFAULT 'HELD', "payloadEnc" TEXT, "labNotice" TEXT NOT NULL DEFAULT 'PENDING', "labNoticeError" TEXT,
  "decidedBy" TEXT, "decidedAt" TIMESTAMP(3), "note" TEXT, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "LabResultHold_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "LabResultHold_registrationId_reportId_reportVersion_key" ON "LabResultHold"("registrationId", "reportId", "reportVersion");
CREATE INDEX "LabResultHold_status_idx" ON "LabResultHold"("status");
