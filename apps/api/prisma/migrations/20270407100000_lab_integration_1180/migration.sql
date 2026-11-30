-- additive (contracts 1.18.0): issuer envelope for the lab hand-over, and the ops maker-checker request for lab facility decisions
ALTER TABLE "LabOrder" ADD COLUMN "issuedEnvelopeEnc" TEXT;

CREATE TABLE "LabFacilityDecisionRequest" (
    "id" TEXT NOT NULL,
    "labId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "note" TEXT,
    "proposedBy" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "decidedBy" TEXT,
    "decidedAt" TIMESTAMP(3),
    "labAnswer" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "LabFacilityDecisionRequest_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "LabFacilityDecisionRequest_labId_status_idx" ON "LabFacilityDecisionRequest"("labId", "status");
