-- Medical travel, round 2. Additive only.
-- AlterTable
ALTER TABLE "TravelAccommodation" ADD COLUMN     "invoiceDueAt" TIMESTAMP(3),
ADD COLUMN     "invoicePaidAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "TravelShift" (
    "id" TEXT NOT NULL,
    "agencyId" TEXT NOT NULL,
    "sub" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "note" TEXT NOT NULL DEFAULT '',
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TravelShift_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TravelSupplierBlock" (
    "id" TEXT NOT NULL,
    "agencyId" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "reason" TEXT NOT NULL DEFAULT '',
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TravelSupplierBlock_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TravelDocumentShare" (
    "id" TEXT NOT NULL,
    "agencyId" TEXT NOT NULL,
    "inquiryId" TEXT NOT NULL,
    "patientSub" TEXT NOT NULL,
    "recordId" TEXT NOT NULL,
    "title" TEXT NOT NULL DEFAULT '',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TravelDocumentShare_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TravelPortal" (
    "agencyId" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "published" BOOLEAN NOT NULL DEFAULT false,
    "headlineEn" TEXT NOT NULL DEFAULT '',
    "headlineAr" TEXT NOT NULL DEFAULT '',
    "aboutEn" TEXT NOT NULL DEFAULT '',
    "aboutAr" TEXT NOT NULL DEFAULT '',
    "accent" TEXT NOT NULL DEFAULT '#362FA2',
    "updatedBy" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TravelPortal_pkey" PRIMARY KEY ("agencyId")
);

-- CreateTable
CREATE TABLE "TravelApiKey" (
    "id" TEXT NOT NULL,
    "agencyId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "prefix" TEXT NOT NULL,
    "keyHash" TEXT NOT NULL,
    "scopes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "lastUsedAt" TIMESTAMP(3),
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TravelApiKey_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TravelAgreementParty" (
    "id" TEXT NOT NULL,
    "agreementId" TEXT NOT NULL,
    "agencyId" TEXT NOT NULL,
    "partyKind" TEXT NOT NULL,
    "partyId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PROPOSED',
    "decidedBy" TEXT,
    "decidedAt" TIMESTAMP(3),

    CONSTRAINT "TravelAgreementParty_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TravelShift_agencyId_startsAt_idx" ON "TravelShift"("agencyId", "startsAt");

-- CreateIndex
CREATE INDEX "TravelSupplierBlock_agencyId_supplierId_startsAt_idx" ON "TravelSupplierBlock"("agencyId", "supplierId", "startsAt");

-- CreateIndex
CREATE INDEX "TravelDocumentShare_agencyId_inquiryId_idx" ON "TravelDocumentShare"("agencyId", "inquiryId");

-- CreateIndex
CREATE INDEX "TravelDocumentShare_patientSub_idx" ON "TravelDocumentShare"("patientSub");

-- CreateIndex
CREATE UNIQUE INDEX "TravelPortal_slug_key" ON "TravelPortal"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "TravelApiKey_keyHash_key" ON "TravelApiKey"("keyHash");

-- CreateIndex
CREATE INDEX "TravelApiKey_agencyId_idx" ON "TravelApiKey"("agencyId");

-- CreateIndex
CREATE INDEX "TravelAgreementParty_partyKind_partyId_idx" ON "TravelAgreementParty"("partyKind", "partyId");

-- CreateIndex
CREATE UNIQUE INDEX "TravelAgreementParty_agreementId_partyKind_partyId_key" ON "TravelAgreementParty"("agreementId", "partyKind", "partyId");
