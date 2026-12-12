-- Depth Master 06.04-06.08 (kiorex.continuity). Additive only: one nullable-safe column with a default, six new tables.
ALTER TABLE "CareFamilyGrant" ADD COLUMN "scopes" TEXT[] DEFAULT ARRAY[]::TEXT[];

CREATE TABLE "RecordShareGrant" (
  "id" TEXT NOT NULL,
  "ownerSub" TEXT NOT NULL,
  "person" TEXT NOT NULL,
  "recipientKind" TEXT NOT NULL,
  "recipientRef" TEXT NOT NULL,
  "recordIds" TEXT[],
  "purpose" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "revokedAt" TIMESTAMP(3),
  CONSTRAINT "RecordShareGrant_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "RecordShareGrant_ownerSub_revokedAt_idx" ON "RecordShareGrant"("ownerSub", "revokedAt");
CREATE INDEX "RecordShareGrant_recipientKind_recipientRef_revokedAt_idx" ON "RecordShareGrant"("recipientKind", "recipientRef", "revokedAt");

CREATE TABLE "RecordAccessEvent" (
  "id" TEXT NOT NULL,
  "ownerSub" TEXT NOT NULL,
  "person" TEXT NOT NULL,
  "actorSub" TEXT NOT NULL,
  "actorRole" TEXT NOT NULL,
  "grantId" TEXT,
  "action" TEXT NOT NULL,
  "outcome" TEXT NOT NULL,
  "code" TEXT,
  "recordId" TEXT,
  "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RecordAccessEvent_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "RecordAccessEvent_ownerSub_person_at_idx" ON "RecordAccessEvent"("ownerSub", "person", "at");
CREATE INDEX "RecordAccessEvent_actorSub_at_idx" ON "RecordAccessEvent"("actorSub", "at");

CREATE TABLE "HandoffEventLog" (
  "id" TEXT NOT NULL,
  "ref" TEXT NOT NULL,
  "eventId" TEXT NOT NULL,
  "stage" TEXT NOT NULL,
  "version" INTEGER,
  "at" TIMESTAMP(3) NOT NULL,
  "failed" BOOLEAN NOT NULL DEFAULT false,
  "partnerUnavailable" BOOLEAN NOT NULL DEFAULT false,
  "source" TEXT NOT NULL,
  "recordedBy" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "HandoffEventLog_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "HandoffEventLog_ref_eventId_key" ON "HandoffEventLog"("ref", "eventId");
CREATE INDEX "HandoffEventLog_ref_at_idx" ON "HandoffEventLog"("ref", "at");

CREATE TABLE "ContinuityException" (
  "id" TEXT NOT NULL,
  "key" TEXT NOT NULL,
  "ref" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "ownerRole" TEXT NOT NULL,
  "severity" TEXT NOT NULL,
  "stage" TEXT NOT NULL,
  "version" INTEGER,
  "status" TEXT NOT NULL DEFAULT 'OPEN',
  "dueAt" TIMESTAMP(3) NOT NULL,
  "firstSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "claimedBy" TEXT,
  "resolvedAt" TIMESTAMP(3),
  "resolvedBy" TEXT,
  "resolution" TEXT,
  "replays" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "ContinuityException_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ContinuityException_key_key" ON "ContinuityException"("key");
CREATE INDEX "ContinuityException_status_ownerRole_dueAt_idx" ON "ContinuityException"("status", "ownerRole", "dueAt");
CREATE INDEX "ContinuityException_ref_idx" ON "ContinuityException"("ref");

CREATE TABLE "RecallItem" (
  "id" TEXT NOT NULL,
  "sub" TEXT NOT NULL,
  "dependantId" TEXT,
  "kind" TEXT NOT NULL,
  "sourceRef" TEXT NOT NULL,
  "dueAt" TIMESTAMP(3) NOT NULL,
  "providerApproved" BOOLEAN NOT NULL DEFAULT false,
  "approvalRef" TEXT,
  "stepState" TEXT NOT NULL DEFAULT 'OPEN',
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "lastAttemptAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "RecallItem_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "RecallItem_sub_kind_sourceRef_key" ON "RecallItem"("sub", "kind", "sourceRef");
CREATE INDEX "RecallItem_stepState_dueAt_idx" ON "RecallItem"("stepState", "dueAt");

CREATE TABLE "RecallOptOut" (
  "sub" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RecallOptOut_pkey" PRIMARY KEY ("sub", "kind")
);
