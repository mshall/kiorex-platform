-- OB-15 Provider Operations Center and OB-21 provisioning orchestration with enterprise onboarding (Mode D), 4 Dec 2026. Additive only.
CREATE TABLE IF NOT EXISTS "ProviderOpsCase" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "dedupeKey" TEXT NOT NULL,
  "applicationId" TEXT,
  "orgRef" TEXT NOT NULL,
  "market" TEXT NOT NULL DEFAULT 'EG',
  "queue" TEXT NOT NULL,
  "subjectKey" TEXT NOT NULL DEFAULT '',
  "reasonCodes" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "requiredAction" TEXT NOT NULL,
  "evidenceRefs" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "riskTier" TEXT NOT NULL DEFAULT 'LOW',
  "priority" TEXT NOT NULL,
  "skill" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'OPEN',
  "assignee" TEXT,
  "slaDueAt" TIMESTAMP(3) NOT NULL,
  "slaBreachedAt" TIMESTAMP(3),
  "slaPausedAt" TIMESTAMP(3),
  "escalationLevel" INTEGER NOT NULL DEFAULT 0,
  "source" TEXT NOT NULL DEFAULT 'DETECTOR',
  "proposal" JSONB,
  "resolution" JSONB,
  "revision" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "resolvedAt" TIMESTAMP(3)
);
CREATE INDEX IF NOT EXISTS "ProviderOpsCase_queue_status_idx" ON "ProviderOpsCase" ("queue", "status");
CREATE INDEX IF NOT EXISTS "ProviderOpsCase_status_slaDueAt_idx" ON "ProviderOpsCase" ("status", "slaDueAt");
CREATE INDEX IF NOT EXISTS "ProviderOpsCase_assignee_status_idx" ON "ProviderOpsCase" ("assignee", "status");
CREATE INDEX IF NOT EXISTS "ProviderOpsCase_applicationId_idx" ON "ProviderOpsCase" ("applicationId");
-- one OPEN case per application, queue and subject: concurrent detector runs never open the same case twice
CREATE UNIQUE INDEX IF NOT EXISTS "ProviderOpsCase_open_unique" ON "ProviderOpsCase" ("dedupeKey") WHERE "status" NOT IN ('RESOLVED', 'CANCELLED');

CREATE TABLE IF NOT EXISTS "ProviderOpsCaseEvent" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "caseId" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "actor" TEXT NOT NULL,
  "data" JSONB NOT NULL DEFAULT '{}',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "ProviderOpsCaseEvent_caseId_createdAt_idx" ON "ProviderOpsCaseEvent" ("caseId", "createdAt");

CREATE TABLE IF NOT EXISTS "ProviderOpsAgent" (
  "sub" TEXT NOT NULL PRIMARY KEY,
  "skills" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "maxOpen" INTEGER NOT NULL DEFAULT 25,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "updatedBy" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL
);

CREATE TABLE IF NOT EXISTS "ProvisioningRun" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "idempotencyKey" TEXT NOT NULL,
  "applicationId" TEXT NOT NULL,
  "orgRef" TEXT NOT NULL,
  "vertical" TEXT NOT NULL,
  "templateKey" TEXT NOT NULL,
  "templateVersion" INTEGER NOT NULL,
  "templateHash" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "attempt" INTEGER NOT NULL DEFAULT 1,
  "errorCode" TEXT,
  "enterpriseId" TEXT,
  "createdBy" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "finishedAt" TIMESTAMP(3)
);
CREATE UNIQUE INDEX IF NOT EXISTS "ProvisioningRun_idempotencyKey_key" ON "ProvisioningRun" ("idempotencyKey");
CREATE INDEX IF NOT EXISTS "ProvisioningRun_applicationId_idx" ON "ProvisioningRun" ("applicationId");
CREATE INDEX IF NOT EXISTS "ProvisioningRun_status_updatedAt_idx" ON "ProvisioningRun" ("status", "updatedAt");
-- one ACTIVE run per application and vertical (a second start answers the running one)
CREATE UNIQUE INDEX IF NOT EXISTS "ProvisioningRun_active_unique" ON "ProvisioningRun" ("applicationId", "vertical") WHERE "status" IN ('PENDING', 'RUNNING', 'FAILED_RETRYABLE', 'COMPENSATING');

CREATE TABLE IF NOT EXISTS "ProvisioningStep" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "runId" TEXT NOT NULL,
  "key" TEXT NOT NULL,
  "ord" INTEGER NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "externalRef" TEXT,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "lastError" TEXT,
  "startedAt" TIMESTAMP(3),
  "finishedAt" TIMESTAMP(3)
);
CREATE UNIQUE INDEX IF NOT EXISTS "ProvisioningStep_runId_key_key" ON "ProvisioningStep" ("runId", "key");
CREATE INDEX IF NOT EXISTS "ProvisioningStep_runId_ord_idx" ON "ProvisioningStep" ("runId", "ord");

CREATE TABLE IF NOT EXISTS "EnterpriseOnboarding" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "parentOrgRef" TEXT NOT NULL,
  "parentApplicationId" TEXT NOT NULL,
  "market" TEXT NOT NULL,
  "label" TEXT,
  "status" TEXT NOT NULL DEFAULT 'DRAFT',
  "rosterSha256" TEXT,
  "reportHash" TEXT,
  "createdBy" TEXT NOT NULL,
  "requestedBy" TEXT,
  "approvedBy" TEXT,
  "approvedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX IF NOT EXISTS "EnterpriseOnboarding_parentOrgRef_idx" ON "EnterpriseOnboarding" ("parentOrgRef");

CREATE TABLE IF NOT EXISTS "EnterpriseUnit" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "enterpriseId" TEXT NOT NULL,
  "unitRef" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "verticals" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "overrides" JSONB NOT NULL DEFAULT '{}',
  "inherited" JSONB NOT NULL DEFAULT '[]',
  "applicationId" TEXT,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "errorCode" TEXT,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "EnterpriseUnit_enterpriseId_unitRef_key" ON "EnterpriseUnit" ("enterpriseId", "unitRef");
CREATE INDEX IF NOT EXISTS "EnterpriseUnit_enterpriseId_status_idx" ON "EnterpriseUnit" ("enterpriseId", "status");
