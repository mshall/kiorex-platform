-- Patient feedback engine (contracts 1.64.0, kiorex.patient_feedback). Additive only: new nullable or defaulted columns and new tables.
ALTER TABLE "Review" ADD COLUMN "providerType" TEXT NOT NULL DEFAULT 'CLINIC_DOCTOR';
ALTER TABLE "Review" ADD COLUMN "source" TEXT NOT NULL DEFAULT 'KIOREX_BOOKING';
ALTER TABLE "Review" ADD COLUMN "orgRef" TEXT;
ALTER TABLE "Review" ADD COLUMN "dimensions" JSONB;
ALTER TABLE "Review" ADD COLUMN "configVersion" INTEGER;
ALTER TABLE "Review" ADD COLUMN "tags" TEXT[] DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "Review" ADD COLUMN "recommendNps" INTEGER;
ALTER TABLE "Review" ADD COLUMN "authorLabel" TEXT;
ALTER TABLE "Review" ADD COLUMN "locale" TEXT;
ALTER TABLE "Review" ADD COLUMN "commentState" TEXT NOT NULL DEFAULT 'NONE';
ALTER TABLE "Review" ADD COLUMN "countsInRating" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "Review" ADD COLUMN "replyAt" TIMESTAMP(3);
ALTER TABLE "Review" ADD COLUMN "reportCount" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Review" ADD COLUMN "surveyResponseId" TEXT;
CREATE INDEX "Review_providerType_providerId_status_idx" ON "Review"("providerType", "providerId", "status");

ALTER TABLE "ModerationCase" ADD COLUMN "kind" TEXT NOT NULL DEFAULT 'FILTER';
ALTER TABLE "ModerationCase" ADD COLUMN "matches" JSONB;
ALTER TABLE "ModerationCase" ADD COLUMN "note" TEXT;
CREATE INDEX "ModerationCase_reviewId_idx" ON "ModerationCase"("reviewId");

CREATE TABLE "ProviderRating" (
    "id" TEXT NOT NULL,
    "providerType" TEXT NOT NULL,
    "providerRef" TEXT NOT NULL,
    "orgRef" TEXT,
    "average" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "count" INTEGER NOT NULL DEFAULT 0,
    "distribution" JSONB NOT NULL,
    "dimensions" JSONB NOT NULL,
    "bayesScore" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ProviderRating_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ProviderRating_providerType_providerRef_key" ON "ProviderRating"("providerType", "providerRef");
CREATE INDEX "ProviderRating_providerType_bayesScore_idx" ON "ProviderRating"("providerType", "bayesScore");

CREATE TABLE "ReviewTypeConfig" (
    "providerType" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "dimensions" JSONB NOT NULL,
    "tags" JSONB NOT NULL,
    "updatedBy" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ReviewTypeConfig_pkey" PRIMARY KEY ("providerType")
);

CREATE TABLE "ReviewLexiconTerm" (
    "id" TEXT NOT NULL,
    "term" TEXT NOT NULL,
    "lang" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ReviewLexiconTerm_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ReviewLexiconTerm_term_lang_key" ON "ReviewLexiconTerm"("term", "lang");

CREATE TABLE "ReviewSetting" (
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "updatedBy" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ReviewSetting_pkey" PRIMARY KEY ("key")
);

CREATE TABLE "ReviewReport" (
    "id" TEXT NOT NULL,
    "reviewId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "reporterKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ReviewReport_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ReviewReport_reviewId_reporterKey_key" ON "ReviewReport"("reviewId", "reporterKey");
