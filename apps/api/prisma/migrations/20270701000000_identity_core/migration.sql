
-- AlterTable
ALTER TABLE "RegistryPractitioner" ADD COLUMN     "displayName" TEXT,
ADD COLUMN     "languages" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "mergedIntoId" TEXT,
ADD COLUMN     "profession" TEXT NOT NULL DEFAULT 'PHYSICIAN',
ADD COLUMN     "subSpecialties" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "RegistryFacility" ADD COLUMN     "mergedIntoId" TEXT,
ADD COLUMN     "organizationId" TEXT;

-- CreateTable
CREATE TABLE "MasterOrganization" (
    "id" TEXT NOT NULL,
    "market" TEXT NOT NULL DEFAULT 'EG',
    "classifications" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "legalName" TEXT NOT NULL,
    "legalNameAr" TEXT NOT NULL,
    "tradingNames" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "registrationAuthority" TEXT NOT NULL,
    "registrationNumber" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "mergedIntoId" TEXT,
    "createdBy" TEXT NOT NULL,
    "verifiedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MasterOrganization_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MasterOrganizationName" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "legalName" TEXT NOT NULL,
    "legalNameAr" TEXT NOT NULL,
    "replacedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "proposalId" TEXT NOT NULL,

    CONSTRAINT "MasterOrganizationName_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RegistryBranch" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "facilityId" TEXT,
    "market" TEXT NOT NULL DEFAULT 'EG',
    "nameEn" TEXT NOT NULL,
    "nameAr" TEXT NOT NULL,
    "timezone" TEXT NOT NULL DEFAULT 'Africa/Cairo',
    "address" TEXT,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "mergedIntoId" TEXT,
    "createdBy" TEXT NOT NULL,
    "verifiedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RegistryBranch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkforceIdentity" (
    "id" TEXT NOT NULL,
    "accountSub" TEXT,
    "market" TEXT NOT NULL DEFAULT 'EG',
    "nameEn" TEXT NOT NULL,
    "nameAr" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "mergedIntoId" TEXT,
    "createdBy" TEXT NOT NULL,
    "verifiedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WorkforceIdentity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IdentityRegistration" (
    "id" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "market" TEXT NOT NULL,
    "authority" TEXT NOT NULL,
    "scheme" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "valueNorm" TEXT NOT NULL,
    "validTo" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "IdentityRegistration_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IdentityMapping" (
    "id" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "canonicalId" TEXT NOT NULL,
    "originalCanonicalId" TEXT NOT NULL,
    "product" TEXT NOT NULL,
    "sourceOrgRef" TEXT NOT NULL DEFAULT '',
    "localId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "migrationRunId" TEXT,
    "createdBy" TEXT NOT NULL,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "IdentityMapping_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IdentityDuplicateCandidate" (
    "id" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "aId" TEXT NOT NULL,
    "bId" TEXT NOT NULL,
    "strength" TEXT NOT NULL,
    "reasons" TEXT[],
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "decidedBy" TEXT,
    "decidedAt" TIMESTAMP(3),
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "IdentityDuplicateCandidate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IdentityProposal" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "evidenceRefs" TEXT[],
    "reason" TEXT NOT NULL,
    "contentHash" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "proposedBy" TEXT NOT NULL,
    "decidedBy" TEXT,
    "decidedAt" TIMESTAMP(3),
    "result" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "IdentityProposal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IdentityMergeRecord" (
    "id" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "targetId" TEXT NOT NULL,
    "changes" JSONB NOT NULL,
    "proposalId" TEXT NOT NULL,
    "undoneBy" TEXT,
    "undoneAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "IdentityMergeRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IdentityMigrationRun" (
    "id" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRY_RUN',
    "summary" JSONB NOT NULL,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "IdentityMigrationRun_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IdentityMigrationItem" (
    "id" TEXT NOT NULL,
    "runId" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "product" TEXT NOT NULL,
    "sourceOrgRef" TEXT NOT NULL DEFAULT '',
    "localId" TEXT NOT NULL,
    "facts" JSONB NOT NULL,
    "decision" TEXT NOT NULL,
    "candidateIds" TEXT[] DEFAULT ARRAY[]::TEXT[],

    CONSTRAINT "IdentityMigrationItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "MasterOrganization_status_idx" ON "MasterOrganization"("status");

-- CreateIndex
CREATE UNIQUE INDEX "MasterOrganization_market_registrationAuthority_registratio_key" ON "MasterOrganization"("market", "registrationAuthority", "registrationNumber");

-- CreateIndex
CREATE INDEX "MasterOrganizationName_organizationId_idx" ON "MasterOrganizationName"("organizationId");

-- CreateIndex
CREATE INDEX "RegistryBranch_organizationId_idx" ON "RegistryBranch"("organizationId");

-- CreateIndex
CREATE INDEX "RegistryBranch_facilityId_idx" ON "RegistryBranch"("facilityId");

-- CreateIndex
CREATE UNIQUE INDEX "WorkforceIdentity_accountSub_key" ON "WorkforceIdentity"("accountSub");

-- CreateIndex
CREATE INDEX "IdentityRegistration_entityType_entityId_idx" ON "IdentityRegistration"("entityType", "entityId");

-- CreateIndex
CREATE INDEX "IdentityMapping_entityType_canonicalId_idx" ON "IdentityMapping"("entityType", "canonicalId");

-- CreateIndex
CREATE INDEX "IdentityMapping_product_localId_idx" ON "IdentityMapping"("product", "localId");

-- CreateIndex
CREATE INDEX "IdentityDuplicateCandidate_status_entityType_idx" ON "IdentityDuplicateCandidate"("status", "entityType");

-- CreateIndex
CREATE UNIQUE INDEX "IdentityDuplicateCandidate_entityType_aId_bId_key" ON "IdentityDuplicateCandidate"("entityType", "aId", "bId");

-- CreateIndex
CREATE INDEX "IdentityProposal_status_entityType_idx" ON "IdentityProposal"("status", "entityType");

-- CreateIndex
CREATE INDEX "IdentityMergeRecord_entityType_sourceId_idx" ON "IdentityMergeRecord"("entityType", "sourceId");

-- CreateIndex
CREATE INDEX "IdentityMergeRecord_entityType_targetId_idx" ON "IdentityMergeRecord"("entityType", "targetId");

-- CreateIndex
CREATE INDEX "IdentityMigrationItem_runId_decision_idx" ON "IdentityMigrationItem"("runId", "decision");


-- One active holder per identifier, one active mapping per product-local id, one pending merge per source.
CREATE UNIQUE INDEX "IdentityRegistration_one_active" ON "IdentityRegistration"("market", "authority", "scheme", "valueNorm") WHERE "status" = 'ACTIVE';
CREATE UNIQUE INDEX "IdentityMapping_one_active" ON "IdentityMapping"("entityType", "product", "sourceOrgRef", "localId") WHERE "status" <> 'REVOKED';
CREATE UNIQUE INDEX "IdentityMergeRecord_one_open" ON "IdentityMergeRecord"("entityType", "sourceId") WHERE "undoneAt" IS NULL;
