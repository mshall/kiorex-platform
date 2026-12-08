-- Patient-owned insurance memberships (Kiorex profile). Privacy-preserving: last4 + hash only; no full member number.
CREATE TABLE IF NOT EXISTS "PatientInsuranceMembership" (
  "id" TEXT NOT NULL,
  "sub" TEXT NOT NULL,
  "insurerName" TEXT NOT NULL,
  "administratorName" TEXT,
  "planName" TEXT,
  "networkName" TEXT,
  "memberNumberLast4" TEXT,
  "memberNumberHash" TEXT,
  "policyRef" TEXT,
  "relationship" TEXT NOT NULL DEFAULT 'SELF',
  "isPrimary" BOOLEAN NOT NULL DEFAULT false,
  "validFrom" TIMESTAMP(3),
  "validUntil" TIMESTAMP(3),
  "verificationStatus" TEXT NOT NULL DEFAULT 'PATIENT_DECLARED',
  "active" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PatientInsuranceMembership_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "PatientInsuranceMembership_sub_idx" ON "PatientInsuranceMembership"("sub");
CREATE INDEX IF NOT EXISTS "PatientInsuranceMembership_memberNumberHash_idx" ON "PatientInsuranceMembership"("memberNumberHash");
