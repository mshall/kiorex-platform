-- OB-10 (onboarding backlog, 4 Dec 2026): KYC and KYB checks of provider applications, recommendations only; additive.
CREATE TABLE IF NOT EXISTS "ProviderVerificationCheck" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "applicationId" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "subjectRef" TEXT NOT NULL,
  "status" TEXT NOT NULL,
  "recommendation" TEXT,
  "provenance" TEXT,
  "checkRef" TEXT,
  "data" JSONB NOT NULL DEFAULT '{}',
  "createdBy" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX IF NOT EXISTS "ProviderVerificationCheck_applicationId_kind_idx" ON "ProviderVerificationCheck" ("applicationId", "kind");
ALTER TABLE "ProviderVerificationCheck" DROP CONSTRAINT IF EXISTS "ProviderVerificationCheck_kind_chk";
ALTER TABLE "ProviderVerificationCheck" ADD CONSTRAINT "ProviderVerificationCheck_kind_chk" CHECK ("kind" IN ('KYC', 'KYB'));
