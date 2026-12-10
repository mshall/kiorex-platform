-- CreateTable
CREATE TABLE "IdentityRelationship" (
    "id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "sourceKind" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "targetKind" TEXT NOT NULL,
    "targetId" TEXT NOT NULL,
    "branchId" TEXT,
    "allBranches" BOOLEAN NOT NULL DEFAULT false,
    "market" TEXT NOT NULL DEFAULT 'EG',
    "permissions" TEXT[],
    "restrictions" JSONB NOT NULL DEFAULT '{}',
    "agreementRef" TEXT,
    "evidenceRef" TEXT,
    "validFrom" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "validTo" TIMESTAMP(3),
    "status" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "requestedBy" TEXT NOT NULL,
    "requestedSide" TEXT NOT NULL,
    "decidedBy" TEXT,
    "decidedAt" TIMESTAMP(3),
    "suspendedBy" TEXT,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "IdentityRelationship_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IdentityChangeEvent" (
    "id" TEXT NOT NULL,
    "subjectType" TEXT NOT NULL,
    "subjectId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "fromStatus" TEXT,
    "toStatus" TEXT NOT NULL,
    "actor" TEXT NOT NULL,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "IdentityChangeEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IdentityCredential" (
    "id" TEXT NOT NULL,
    "subjectKind" TEXT NOT NULL,
    "subjectId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "issuer" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "market" TEXT NOT NULL DEFAULT 'EG',
    "scope" TEXT[],
    "effectiveFrom" TIMESTAMP(3) NOT NULL,
    "expiresAt" TIMESTAMP(3),
    "evidenceRef" TEXT NOT NULL,
    "verificationMethod" TEXT,
    "verificationSource" TEXT,
    "status" TEXT NOT NULL DEFAULT 'SUBMITTED',
    "version" INTEGER NOT NULL DEFAULT 1,
    "submittedBy" TEXT NOT NULL,
    "verifiedBy" TEXT,
    "verifiedAt" TIMESTAMP(3),
    "statusChangedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "IdentityCredential_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IdentityAccountClaim" (
    "id" TEXT NOT NULL,
    "practitionerId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "intendedSub" TEXT,
    "intendedPhoneHash" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ISSUED',
    "version" INTEGER NOT NULL DEFAULT 1,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "claimedBy" TEXT,
    "evidenceRef" TEXT,
    "issuedBy" TEXT NOT NULL,
    "decidedBy" TEXT,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "IdentityAccountClaim_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "IdentityRelationship_sourceKind_sourceId_status_idx" ON "IdentityRelationship"("sourceKind", "sourceId", "status");

-- CreateIndex
CREATE INDEX "IdentityRelationship_targetKind_targetId_status_idx" ON "IdentityRelationship"("targetKind", "targetId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "IdentityChangeEvent_subjectType_subjectId_version_key" ON "IdentityChangeEvent"("subjectType", "subjectId", "version");

-- CreateIndex
CREATE INDEX "IdentityCredential_subjectKind_subjectId_idx" ON "IdentityCredential"("subjectKind", "subjectId");

-- CreateIndex
CREATE INDEX "IdentityCredential_type_issuer_number_market_idx" ON "IdentityCredential"("type", "issuer", "number", "market");

-- CreateIndex
CREATE UNIQUE INDEX "IdentityAccountClaim_tokenHash_key" ON "IdentityAccountClaim"("tokenHash");

-- CreateIndex
CREATE INDEX "IdentityAccountClaim_practitionerId_status_idx" ON "IdentityAccountClaim"("practitionerId", "status");


-- At most one open relationship per type, pair and branch; at most one open claim per practitioner.
CREATE UNIQUE INDEX "IdentityRelationship_open_key" ON "IdentityRelationship" ("type", "sourceKind", "sourceId", "targetKind", "targetId", COALESCE("branchId", ''))
  WHERE "status" IN ('PENDING_COUNTERPARTY', 'UNDER_VERIFICATION', 'ACTIVE', 'SUSPENDED');
CREATE UNIQUE INDEX "IdentityAccountClaim_open_key" ON "IdentityAccountClaim" ("practitionerId") WHERE "status" IN ('ISSUED', 'PENDING_REVIEW');
