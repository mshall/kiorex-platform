-- identity-core: identity disputes, departments and cost centres, practitioner titles (additive)
ALTER TABLE "RegistryPractitioner" ADD COLUMN "titles" TEXT[] DEFAULT ARRAY[]::TEXT[];

CREATE TABLE "IdentityDispute" (
  "id" TEXT NOT NULL, "entityType" TEXT NOT NULL, "entityId" TEXT NOT NULL, "reason" TEXT NOT NULL, "evidenceRefs" TEXT[], "status" TEXT NOT NULL DEFAULT 'OPEN',
  "openedBy" TEXT NOT NULL, "resolvedBy" TEXT, "resolution" TEXT, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "resolvedAt" TIMESTAMP(3),
  CONSTRAINT "IdentityDispute_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "IdentityDispute_status_entityType_idx" ON "IdentityDispute"("status", "entityType");
CREATE INDEX "IdentityDispute_entityType_entityId_idx" ON "IdentityDispute"("entityType", "entityId");
-- One open dispute per record.
CREATE UNIQUE INDEX "IdentityDispute_one_open" ON "IdentityDispute"("entityType", "entityId") WHERE "status" = 'OPEN';

CREATE TABLE "IdentityOrgUnit" (
  "id" TEXT NOT NULL, "organizationId" TEXT NOT NULL, "parentId" TEXT, "branchId" TEXT, "kind" TEXT NOT NULL, "code" TEXT NOT NULL,
  "nameEn" TEXT NOT NULL, "nameAr" TEXT NOT NULL, "active" BOOLEAN NOT NULL DEFAULT true, "createdBy" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "IdentityOrgUnit_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "IdentityOrgUnit_organizationId_kind_code_key" ON "IdentityOrgUnit"("organizationId", "kind", "code");
