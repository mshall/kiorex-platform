-- ADR-101 brief A step 7: hub templates and per-organisation sender profiles, both maker-checker. Additive.
CREATE TABLE "CommsTemplate" (
  "id" TEXT NOT NULL, "key" TEXT NOT NULL, "version" INTEGER NOT NULL, "purposes" TEXT[] DEFAULT ARRAY[]::TEXT[], "variables" JSONB NOT NULL, "required" TEXT[] DEFAULT ARRAY[]::TEXT[],
  "textEn" TEXT NOT NULL, "textAr" TEXT NOT NULL, "subjectEn" TEXT NOT NULL, "subjectAr" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'DRAFT', "createdBy" TEXT NOT NULL, "approvedBy" TEXT, "decisionNote" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CommsTemplate_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "CommsTemplate_key_version_key" ON "CommsTemplate"("key", "version");
CREATE INDEX "CommsTemplate_key_status_idx" ON "CommsTemplate"("key", "status");
CREATE TABLE "CommsSenderProfile" (
  "id" TEXT NOT NULL, "orgId" TEXT NOT NULL, "market" TEXT NOT NULL DEFAULT 'EG', "emailFromName" TEXT, "replyTo" TEXT, "smsSenderId" TEXT, "whatsappMode" TEXT NOT NULL DEFAULT 'SHARED',
  "status" TEXT NOT NULL DEFAULT 'PENDING', "createdBy" TEXT NOT NULL, "approvedBy" TEXT, "decisionNote" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CommsSenderProfile_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "CommsSenderProfile_orgId_market_status_idx" ON "CommsSenderProfile"("orgId", "market", "status");
