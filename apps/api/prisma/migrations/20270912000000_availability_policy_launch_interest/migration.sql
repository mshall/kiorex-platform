-- Depth Master 04/05: availability policy versions (append-only mode history with rollback and emergency pause) and consented launch interest. Additive only.
CREATE TABLE "AvailabilityPolicyVersion" (
    "id" TEXT NOT NULL,
    "scopeId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "mode" TEXT NOT NULL,
    "paused" BOOLEAN NOT NULL DEFAULT false,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "effectiveFrom" TIMESTAMP(3),
    "note" TEXT NOT NULL,
    "rollbackOf" TEXT,
    "emergency" BOOLEAN NOT NULL DEFAULT false,
    "createdBy" TEXT NOT NULL,
    "approvedBy" TEXT,
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AvailabilityPolicyVersion_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "AvailabilityPolicyVersion_scopeId_version_key" ON "AvailabilityPolicyVersion"("scopeId", "version");
CREATE INDEX "AvailabilityPolicyVersion_scopeId_status_effectiveFrom_idx" ON "AvailabilityPolicyVersion"("scopeId", "status", "effectiveFrom");

CREATE TABLE "LaunchInterest" (
    "id" TEXT NOT NULL,
    "market" TEXT NOT NULL,
    "service" TEXT NOT NULL,
    "district" TEXT,
    "kind" TEXT NOT NULL DEFAULT 'LAUNCH',
    "contactKind" TEXT NOT NULL,
    "contactEnc" TEXT NOT NULL,
    "contactHash" TEXT NOT NULL,
    "locale" TEXT NOT NULL DEFAULT 'ar',
    "consentedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "consentText" TEXT NOT NULL,
    "withdrawToken" TEXT NOT NULL,
    "withdrawnAt" TIMESTAMP(3),
    "notifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "LaunchInterest_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "LaunchInterest_withdrawToken_key" ON "LaunchInterest"("withdrawToken");
CREATE UNIQUE INDEX "LaunchInterest_market_service_kind_contactHash_key" ON "LaunchInterest"("market", "service", "kind", "contactHash");
CREATE INDEX "LaunchInterest_market_service_withdrawnAt_idx" ON "LaunchInterest"("market", "service", "withdrawnAt");
