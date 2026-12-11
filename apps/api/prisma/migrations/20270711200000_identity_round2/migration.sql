-- identity-access round 2 (additive)
ALTER TABLE "IdentityAccountClaim" ADD COLUMN "facilityId" TEXT, ADD COLUMN "confirmedBy" TEXT, ADD COLUMN "confirmedAt" TIMESTAMP(3);

CREATE TABLE "IdentityNotice" (
  "id" TEXT NOT NULL, "recipientKind" TEXT NOT NULL, "recipientId" TEXT NOT NULL, "kind" TEXT NOT NULL, "refType" TEXT NOT NULL, "refId" TEXT NOT NULL,
  "dueAt" TIMESTAMP(3), "readAt" TIMESTAMP(3), "dedupeKey" TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "IdentityNotice_pkey" PRIMARY KEY ("id"));
CREATE UNIQUE INDEX "IdentityNotice_dedupeKey_key" ON "IdentityNotice"("dedupeKey");
CREATE INDEX "IdentityNotice_recipientKind_recipientId_createdAt_idx" ON "IdentityNotice"("recipientKind", "recipientId", "createdAt");

CREATE TABLE "IdentityReviewItem" (
  "id" TEXT NOT NULL, "kind" TEXT NOT NULL, "refType" TEXT NOT NULL, "refId" TEXT NOT NULL, "subjectKind" TEXT NOT NULL, "subjectId" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'OPEN', "resolution" TEXT, "resolvedBy" TEXT, "resolvedAt" TIMESTAMP(3), "dedupeKey" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "IdentityReviewItem_pkey" PRIMARY KEY ("id"));
CREATE UNIQUE INDEX "IdentityReviewItem_dedupeKey_key" ON "IdentityReviewItem"("dedupeKey");
CREATE INDEX "IdentityReviewItem_status_createdAt_idx" ON "IdentityReviewItem"("status", "createdAt");

CREATE TABLE "IdentityAccountDispute" (
  "id" TEXT NOT NULL, "practitionerId" TEXT NOT NULL, "raisedBy" TEXT NOT NULL, "evidenceRef" TEXT NOT NULL, "status" TEXT NOT NULL DEFAULT 'OPEN',
  "decidedBy" TEXT, "reason" TEXT, "version" INTEGER NOT NULL DEFAULT 1, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "decidedAt" TIMESTAMP(3),
  CONSTRAINT "IdentityAccountDispute_pkey" PRIMARY KEY ("id"));
CREATE INDEX "IdentityAccountDispute_status_createdAt_idx" ON "IdentityAccountDispute"("status", "createdAt");
CREATE INDEX "IdentityAccountDispute_practitionerId_idx" ON "IdentityAccountDispute"("practitionerId");
CREATE UNIQUE INDEX "IdentityAccountDispute_one_open" ON "IdentityAccountDispute"("practitionerId", "raisedBy") WHERE "status" = 'OPEN';
