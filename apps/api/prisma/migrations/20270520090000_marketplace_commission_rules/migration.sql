-- Marketplace commission rules (independent of COM-2 rates and Kiorly subscription prices).
-- Egypt launch seeds are DRAFT only; ACTIVE accrues. Publishing does not enable patient collection.

CREATE TABLE IF NOT EXISTS "MarketplaceCommissionRule" (
  "id" TEXT NOT NULL,
  "ruleKey" TEXT NOT NULL,
  "market" TEXT NOT NULL,
  "service" TEXT NOT NULL,
  "bookingSource" TEXT NOT NULL,
  "visitKind" TEXT NOT NULL,
  "scope" TEXT NOT NULL DEFAULT 'MARKET',
  "scopeRef" TEXT,
  "version" INTEGER NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'DRAFT',
  "percentBps" INTEGER NOT NULL,
  "capMinor" INTEGER,
  "requiresPackageCap" BOOLEAN NOT NULL DEFAULT false,
  "eligibilityNote" TEXT NOT NULL,
  "effectiveFrom" TIMESTAMP(3) NOT NULL,
  "effectiveTo" TIMESTAMP(3),
  "requestedFrom" TIMESTAMP(3),
  "provenance" TEXT,
  "seedVersion" INTEGER,
  "proposedBy" TEXT NOT NULL,
  "proposedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "decidedBy" TEXT,
  "decidedAt" TIMESTAMP(3),
  "decisionNote" TEXT,
  CONSTRAINT "MarketplaceCommissionRule_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "MarketplaceCommissionRule_ruleKey_version_key" ON "MarketplaceCommissionRule"("ruleKey", "version");
CREATE INDEX IF NOT EXISTS "MarketplaceCommissionRule_market_service_status_effectiveFrom_idx" ON "MarketplaceCommissionRule"("market", "service", "status", "effectiveFrom");
CREATE INDEX IF NOT EXISTS "MarketplaceCommissionRule_scope_scopeRef_status_idx" ON "MarketplaceCommissionRule"("scope", "scopeRef", "status");
CREATE INDEX IF NOT EXISTS "MarketplaceCommissionRule_status_proposedAt_idx" ON "MarketplaceCommissionRule"("status", "proposedAt");

CREATE TABLE IF NOT EXISTS "MarketplaceCommissionAccrual" (
  "id" TEXT NOT NULL,
  "eventKey" TEXT NOT NULL,
  "eventType" TEXT NOT NULL,
  "market" TEXT NOT NULL,
  "service" TEXT NOT NULL,
  "bookingSource" TEXT NOT NULL,
  "facilityRef" TEXT,
  "packageRef" TEXT,
  "bookingRef" TEXT,
  "patientFacilityKnown" BOOLEAN NOT NULL DEFAULT false,
  "basisMinor" INTEGER NOT NULL,
  "commissionMinor" INTEGER NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'EGP',
  "ruleId" TEXT,
  "ruleVersion" INTEGER,
  "ruleKey" TEXT,
  "reason" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "MarketplaceCommissionAccrual_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "MarketplaceCommissionAccrual_eventKey_eventType_key" ON "MarketplaceCommissionAccrual"("eventKey", "eventType");
CREATE INDEX IF NOT EXISTS "MarketplaceCommissionAccrual_facilityRef_createdAt_idx" ON "MarketplaceCommissionAccrual"("facilityRef", "createdAt");
CREATE INDEX IF NOT EXISTS "MarketplaceCommissionAccrual_bookingRef_createdAt_idx" ON "MarketplaceCommissionAccrual"("bookingRef", "createdAt");
CREATE INDEX IF NOT EXISTS "MarketplaceCommissionAccrual_ruleId_ruleVersion_idx" ON "MarketplaceCommissionAccrual"("ruleId", "ruleVersion");
