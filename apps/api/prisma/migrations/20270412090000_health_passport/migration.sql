-- Kiorex Digital Health Passport (kxhp1): additive tables only. No demographic values are stored here, only ids, closed codes and field names.
CREATE TABLE "PassportTokenIssue" (
    "id" TEXT NOT NULL,
    "jti" TEXT NOT NULL,
    "subjectSub" TEXT NOT NULL,
    "dependantId" TEXT,
    "purpose" TEXT NOT NULL,
    "providerScope" TEXT NOT NULL,
    "sessionSid" TEXT,
    "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "redeemedAt" TIMESTAMP(3),
    "redeemedByOrgId" TEXT,
    "revokedAt" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'ISSUED',

    CONSTRAINT "PassportTokenIssue_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PassportShareGrant" (
    "id" TEXT NOT NULL,
    "subjectSub" TEXT NOT NULL,
    "dependantId" TEXT,
    "providerOrgId" TEXT NOT NULL,
    "providerProduct" TEXT NOT NULL,
    "providerName" TEXT,
    "fields" TEXT[],
    "purpose" TEXT NOT NULL,
    "grantedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),

    CONSTRAINT "PassportShareGrant_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PassportApproval" (
    "id" TEXT NOT NULL,
    "subjectSub" TEXT NOT NULL,
    "dependantId" TEXT,
    "providerOrgId" TEXT NOT NULL,
    "providerProduct" TEXT NOT NULL,
    "providerName" TEXT,
    "purpose" TEXT NOT NULL,
    "requestedFields" TEXT[],
    "jti" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "grantId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "decidedAt" TIMESTAMP(3),
    "deliveredAt" TIMESTAMP(3),

    CONSTRAINT "PassportApproval_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PassportShareEvent" (
    "id" TEXT NOT NULL,
    "subjectSub" TEXT NOT NULL,
    "dependantId" TEXT,
    "kind" TEXT NOT NULL,
    "grantId" TEXT,
    "approvalId" TEXT,
    "jti" TEXT,
    "providerOrgId" TEXT,
    "providerProduct" TEXT,
    "providerName" TEXT,
    "purpose" TEXT,
    "fields" TEXT[],
    "reasonCode" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PassportShareEvent_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "PassportTokenIssue_jti_key" ON "PassportTokenIssue"("jti");
CREATE INDEX "PassportTokenIssue_subjectSub_status_idx" ON "PassportTokenIssue"("subjectSub", "status");
CREATE INDEX "PassportTokenIssue_expiresAt_idx" ON "PassportTokenIssue"("expiresAt");
CREATE INDEX "PassportShareGrant_subjectSub_revokedAt_idx" ON "PassportShareGrant"("subjectSub", "revokedAt");
CREATE INDEX "PassportShareGrant_providerOrgId_providerProduct_subjectSub_idx" ON "PassportShareGrant"("providerOrgId", "providerProduct", "subjectSub");
CREATE INDEX "PassportApproval_subjectSub_status_idx" ON "PassportApproval"("subjectSub", "status");
CREATE INDEX "PassportApproval_providerOrgId_providerProduct_idx" ON "PassportApproval"("providerOrgId", "providerProduct");
CREATE INDEX "PassportShareEvent_subjectSub_createdAt_idx" ON "PassportShareEvent"("subjectSub", "createdAt");
