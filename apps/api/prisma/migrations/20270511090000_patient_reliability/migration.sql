-- Patient reliability record (founder 4 Dec 2026: no public patient rating; a private, fact-based record instead). Flags kiorex.patient_reliability,
-- kiorex.valued_patient_badge, kiorex.reliability_deposit_rule (launch-locked: counsel review, Egypt law 151/2020 and medical ethics). Additive only.
ALTER TABLE "BookingIntent" ADD COLUMN "urgency" TEXT;

CREATE TABLE "ReliabilityFact" (
    "id" TEXT NOT NULL,
    "sub" TEXT NOT NULL,
    "providerKey" TEXT NOT NULL,
    "providerType" TEXT NOT NULL,
    "sourceType" TEXT NOT NULL,
    "sourceRef" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "urgent" BOOLEAN NOT NULL DEFAULT false,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "excuseCode" TEXT,
    "excusedBy" TEXT,
    "excusedAt" TIMESTAMP(3),
    "purpose" TEXT NOT NULL DEFAULT 'BOOKING_PROTECTION',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ReliabilityFact_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ReliabilityFact_sourceType_sourceRef_kind_key" ON "ReliabilityFact"("sourceType", "sourceRef", "kind");
CREATE INDEX "ReliabilityFact_sub_occurredAt_idx" ON "ReliabilityFact"("sub", "occurredAt");
CREATE INDEX "ReliabilityFact_providerKey_sub_idx" ON "ReliabilityFact"("providerKey", "sub");
CREATE INDEX "ReliabilityFact_expiresAt_idx" ON "ReliabilityFact"("expiresAt");

CREATE TABLE "ReliabilityDispute" (
    "id" TEXT NOT NULL,
    "factId" TEXT NOT NULL,
    "sub" TEXT NOT NULL,
    "reasonCode" TEXT NOT NULL,
    "note" TEXT,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "resolutionReason" TEXT,
    "resolvedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMP(3),
    CONSTRAINT "ReliabilityDispute_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "ReliabilityDispute_status_createdAt_idx" ON "ReliabilityDispute"("status", "createdAt");
CREATE INDEX "ReliabilityDispute_factId_idx" ON "ReliabilityDispute"("factId");
CREATE INDEX "ReliabilityDispute_sub_idx" ON "ReliabilityDispute"("sub");

CREATE TABLE "ReliabilityConfig" (
    "market" TEXT NOT NULL,
    "windowBookings" INTEGER NOT NULL DEFAULT 10,
    "windowMonths" INTEGER NOT NULL DEFAULT 12,
    "newPatientMinBookings" INTEGER NOT NULL DEFAULT 3,
    "lateCancelHours" JSONB NOT NULL,
    "depositNoShowThreshold" INTEGER NOT NULL DEFAULT 2,
    "depositAmountMinor" INTEGER NOT NULL DEFAULT 0,
    "badgeMinAttended" INTEGER NOT NULL DEFAULT 5,
    "shareAcrossProviders" BOOLEAN NOT NULL DEFAULT true,
    "wording" JSONB NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "updatedBy" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ReliabilityConfig_pkey" PRIMARY KEY ("market")
);

CREATE TABLE "ReliabilityBadgeGrant" (
    "id" TEXT NOT NULL,
    "sub" TEXT NOT NULL,
    "providerKey" TEXT NOT NULL,
    "grantedBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ReliabilityBadgeGrant_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ReliabilityBadgeGrant_sub_providerKey_key" ON "ReliabilityBadgeGrant"("sub", "providerKey");

CREATE TABLE "PatientReliabilityPrefs" (
    "sub" TEXT NOT NULL,
    "badgeConsent" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "PatientReliabilityPrefs_pkey" PRIMARY KEY ("sub")
);

CREATE TABLE "ConductReport" (
    "id" TEXT NOT NULL,
    "sub" TEXT NOT NULL,
    "providerKey" TEXT NOT NULL,
    "bookingRef" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "note" TEXT,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "outcome" TEXT,
    "decidedBy" TEXT,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decidedAt" TIMESTAMP(3),
    CONSTRAINT "ConductReport_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "ConductReport_status_createdAt_idx" ON "ConductReport"("status", "createdAt");
CREATE INDEX "ConductReport_sub_idx" ON "ConductReport"("sub");

CREATE TABLE "AccountSanction" (
    "id" TEXT NOT NULL,
    "sub" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "reportId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "endsAt" TIMESTAMP(3),
    "appealNote" TEXT,
    "appealedAt" TIMESTAMP(3),
    "appealDecision" TEXT,
    "appealReason" TEXT,
    "decidedBy" TEXT,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decidedAt" TIMESTAMP(3),
    CONSTRAINT "AccountSanction_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "AccountSanction_sub_status_idx" ON "AccountSanction"("sub", "status");
CREATE INDEX "AccountSanction_status_idx" ON "AccountSanction"("status");
