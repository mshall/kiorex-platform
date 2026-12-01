-- PROVIDER-ADAPTERS: additive only (five new tables, no change to existing ones, no backfill).
CREATE TABLE "ProviderAudit" (
    "id" TEXT NOT NULL,
    "direction" TEXT NOT NULL,
    "family" TEXT NOT NULL,
    "adapterId" TEXT NOT NULL,
    "mode" TEXT NOT NULL,
    "provenance" TEXT NOT NULL,
    "operation" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "outcome" TEXT NOT NULL,
    "errorCode" TEXT,
    "httpStatus" INTEGER,
    "attempts" INTEGER NOT NULL DEFAULT 1,
    "durationMs" INTEGER NOT NULL DEFAULT 0,
    "idempotencyKey" TEXT,
    "correlationId" TEXT,
    "vendorRef" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ProviderAudit_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "ProviderAudit_family_adapterId_createdAt_idx" ON "ProviderAudit"("family", "adapterId", "createdAt");
CREATE INDEX "ProviderAudit_tenantId_createdAt_idx" ON "ProviderAudit"("tenantId", "createdAt");

CREATE TABLE "ProviderIdempotency" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "family" TEXT NOT NULL,
    "adapterId" TEXT NOT NULL,
    "keyHash" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "vendorRef" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ProviderIdempotency_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ProviderIdempotency_tenantId_family_adapterId_keyHash_key" ON "ProviderIdempotency"("tenantId", "family", "adapterId", "keyHash");

CREATE TABLE "ProviderWebhookReceipt" (
    "id" TEXT NOT NULL,
    "family" TEXT NOT NULL,
    "adapterId" TEXT NOT NULL,
    "eventHash" TEXT NOT NULL,
    "tenantId" TEXT,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ProviderWebhookReceipt_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ProviderWebhookReceipt_family_adapterId_eventHash_key" ON "ProviderWebhookReceipt"("family", "adapterId", "eventHash");

CREATE TABLE "ProviderHealth" (
    "id" TEXT NOT NULL,
    "family" TEXT NOT NULL,
    "adapterId" TEXT NOT NULL,
    "environment" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "lastCheckAt" TIMESTAMP(3) NOT NULL,
    "lastOkAt" TIMESTAMP(3),
    "lastError" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ProviderHealth_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ProviderHealth_family_adapterId_environment_key" ON "ProviderHealth"("family", "adapterId", "environment");

CREATE TABLE "ProviderModeOverride" (
    "id" TEXT NOT NULL,
    "family" TEXT NOT NULL,
    "environment" TEXT NOT NULL,
    "mode" TEXT NOT NULL,
    "setBy" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ProviderModeOverride_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ProviderModeOverride_family_environment_key" ON "ProviderModeOverride"("family", "environment");

CREATE TABLE "ProviderOtp" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "refHash" TEXT NOT NULL,
    "phoneHash" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "state" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ProviderOtp_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ProviderOtp_tenantId_refHash_key" ON "ProviderOtp"("tenantId", "refHash");
