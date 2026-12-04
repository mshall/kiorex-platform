-- OB-18 (onboarding backlog, 4 Dec 2026): credential-led marketplace restrictions; additive.
CREATE TABLE IF NOT EXISTS "MarketplaceRestriction" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "orgRef" TEXT NOT NULL,
  "capability" TEXT NOT NULL,
  "reasonCode" TEXT NOT NULL,
  "applicationId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "liftedAt" TIMESTAMP(3),
  "liftedBy" TEXT
);
CREATE INDEX IF NOT EXISTS "MarketplaceRestriction_orgRef_liftedAt_idx" ON "MarketplaceRestriction" ("orgRef", "liftedAt");
-- one ACTIVE restriction per organisation and capability
CREATE UNIQUE INDEX IF NOT EXISTS "MarketplaceRestriction_active_unique" ON "MarketplaceRestriction" ("orgRef", "capability") WHERE "liftedAt" IS NULL;
