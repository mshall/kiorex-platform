-- eRx relay (Clinic prescription events -> bound pharmacy webhook). Additive: two new tables, nothing existing is altered.
CREATE TABLE "RxPharmacyBinding" (
    "id" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "encounterId" TEXT NOT NULL,
    "registrationId" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "RxPharmacyBinding_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "RxPharmacyBinding_clinicId_encounterId_registrationId_key" ON "RxPharmacyBinding"("clinicId", "encounterId", "registrationId");
CREATE INDEX "RxPharmacyBinding_clinicId_encounterId_idx" ON "RxPharmacyBinding"("clinicId", "encounterId");

CREATE TABLE "RxRelayDelivery" (
    "id" TEXT NOT NULL,
    "seq" SERIAL NOT NULL,
    "eventId" TEXT NOT NULL,
    "targetKey" TEXT NOT NULL,
    "registrationId" TEXT,
    "type" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "encounterId" TEXT NOT NULL,
    "prescriptionId" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "status" TEXT NOT NULL,
    "reason" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "claimedUntil" TIMESTAMP(3),
    "lastError" TEXT,
    "lastHttpStatus" INTEGER,
    "outcome" TEXT,
    "envelopeEnc" TEXT,
    "envelopeSha256" TEXT NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sentAt" TIMESTAMP(3),
    "deadAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "RxRelayDelivery_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "RxRelayDelivery_eventId_targetKey_key" ON "RxRelayDelivery"("eventId", "targetKey");
CREATE INDEX "RxRelayDelivery_status_nextAttemptAt_idx" ON "RxRelayDelivery"("status", "nextAttemptAt");
CREATE INDEX "RxRelayDelivery_clinicId_encounterId_idx" ON "RxRelayDelivery"("clinicId", "encounterId");
CREATE INDEX "RxRelayDelivery_registrationId_status_idx" ON "RxRelayDelivery"("registrationId", "status");
CREATE INDEX "RxRelayDelivery_seq_idx" ON "RxRelayDelivery"("seq");
