-- ADR-101 brief A: the communications hub ingress (kiorex.comms_ingress, launch-locked OFF). Additive tables only.
CREATE TABLE "Communication" (
  "id" TEXT NOT NULL, "product" TEXT NOT NULL, "orgId" TEXT NOT NULL, "branchId" TEXT, "market" TEXT NOT NULL DEFAULT 'EG',
  "purpose" TEXT NOT NULL, "templateKey" TEXT NOT NULL, "templateVersion" INTEGER, "locale" TEXT NOT NULL DEFAULT 'ar',
  "recipientRef" TEXT NOT NULL, "recipientKind" TEXT NOT NULL, "subjectRef" TEXT, "contactEnc" TEXT, "variablesEnc" TEXT,
  "consentBasis" TEXT NOT NULL, "consentRef" TEXT, "idempotencyKey" TEXT NOT NULL, "bodyHash" TEXT NOT NULL,
  "state" TEXT NOT NULL, "failureCode" TEXT, "plannedChannels" TEXT[] DEFAULT ARRAY[]::TEXT[], "notBefore" TIMESTAMP(3), "expiresAt" TIMESTAMP(3),
  "dryRun" BOOLEAN NOT NULL DEFAULT false, "correlationId" TEXT, "finalAt" TIMESTAMP(3), "purgedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Communication_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Communication_product_orgId_idempotencyKey_key" ON "Communication"("product", "orgId", "idempotencyKey");
CREATE INDEX "Communication_state_notBefore_idx" ON "Communication"("state", "notBefore");
CREATE INDEX "Communication_orgId_createdAt_idx" ON "Communication"("orgId", "createdAt");
CREATE TABLE "CommunicationAttempt" (
  "id" TEXT NOT NULL, "communicationId" TEXT NOT NULL, "attemptNo" INTEGER NOT NULL, "channel" TEXT NOT NULL, "provider" TEXT,
  "messageLogId" TEXT, "status" TEXT NOT NULL, "failureCode" TEXT, "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CommunicationAttempt_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CommunicationAttempt_communicationId_fkey" FOREIGN KEY ("communicationId") REFERENCES "Communication"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "CommunicationAttempt_communicationId_idx" ON "CommunicationAttempt"("communicationId");
CREATE INDEX "CommunicationAttempt_messageLogId_idx" ON "CommunicationAttempt"("messageLogId");
CREATE TABLE "CommunicationDedupe" (
  "id" TEXT NOT NULL, "orgId" TEXT NOT NULL, "recipientRef" TEXT NOT NULL, "purpose" TEXT NOT NULL, "key" TEXT NOT NULL, "until" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CommunicationDedupe_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "CommunicationDedupe_orgId_recipientRef_purpose_key_key" ON "CommunicationDedupe"("orgId", "recipientRef", "purpose", "key");
CREATE TABLE "CommsNonce" (
  "keyId" TEXT NOT NULL, "nonce" TEXT NOT NULL, "seenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CommsNonce_pkey" PRIMARY KEY ("keyId", "nonce")
);
CREATE INDEX "CommsNonce_seenAt_idx" ON "CommsNonce"("seenAt");
CREATE TABLE "CommsProductConfig" (
  "product" TEXT NOT NULL, "callbackUrl" TEXT, "callbackSecretEnc" TEXT, "allowedIps" TEXT[] DEFAULT ARRAY[]::TEXT[], "orgIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CommsProductConfig_pkey" PRIMARY KEY ("product")
);
