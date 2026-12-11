-- Direct patient payments to a partner (additive).
CREATE TABLE "RaDirectPayment" (
    "id" TEXT NOT NULL,
    "caseId" TEXT NOT NULL,
    "partyRef" TEXT NOT NULL,
    "partyKind" TEXT NOT NULL,
    "amountMinor" INTEGER NOT NULL,
    "currency" TEXT NOT NULL,
    "method" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "paidOn" TIMESTAMP(3) NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'REPORTED',
    "patientAnswer" TEXT,
    "reportedBy" TEXT NOT NULL,
    "decidedBy" TEXT,
    "decidedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "RaDirectPayment_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "RaDirectPayment_partyRef_reference_key" ON "RaDirectPayment"("partyRef", "reference");
CREATE INDEX "RaDirectPayment_caseId_idx" ON "RaDirectPayment"("caseId");
CREATE INDEX "RaDirectPayment_state_idx" ON "RaDirectPayment"("state");
