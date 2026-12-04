-- Vertical world-class programme wave 2 (wc-patient), additive: patient-side receipts for vertical self-booking (S01), forms (S03/T02), plan acceptance (S16) and the family view grant (N04).
CREATE TABLE "VerticalBooking" (
    "id" TEXT NOT NULL,
    "sub" TEXT NOT NULL,
    "dependantId" TEXT,
    "product" TEXT NOT NULL,
    "registrationId" TEXT,
    "orgRef" TEXT NOT NULL,
    "providerName" TEXT NOT NULL,
    "serviceRef" TEXT NOT NULL,
    "serviceName" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "holdRef" TEXT NOT NULL,
    "holdId" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "bookingRef" TEXT,
    "depositRequiredMinor" INTEGER,
    "currency" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "VerticalBooking_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "VerticalBooking_holdRef_key" ON "VerticalBooking"("holdRef");
CREATE INDEX "VerticalBooking_sub_status_idx" ON "VerticalBooking"("sub", "status");
CREATE INDEX "VerticalBooking_product_orgRef_idx" ON "VerticalBooking"("product", "orgRef");

CREATE TABLE "VerticalFormReceipt" (
    "id" TEXT NOT NULL,
    "sub" TEXT NOT NULL,
    "dependantId" TEXT,
    "product" TEXT NOT NULL,
    "registrationId" TEXT,
    "orgRef" TEXT NOT NULL,
    "templateRef" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "submissionId" TEXT NOT NULL,
    "answersSha256" TEXT NOT NULL,
    "score" INTEGER,
    "scoreMax" INTEGER,
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "VerticalFormReceipt_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "VerticalFormReceipt_product_orgRef_submissionId_key" ON "VerticalFormReceipt"("product", "orgRef", "submissionId");
CREATE INDEX "VerticalFormReceipt_sub_product_orgRef_idx" ON "VerticalFormReceipt"("sub", "product", "orgRef");

CREATE TABLE "VerticalPlanAcceptance" (
    "id" TEXT NOT NULL,
    "sub" TEXT NOT NULL,
    "dependantId" TEXT,
    "product" TEXT NOT NULL,
    "registrationId" TEXT,
    "orgRef" TEXT NOT NULL,
    "planRef" TEXT NOT NULL,
    "planVersion" INTEGER NOT NULL,
    "estimateSha256" TEXT NOT NULL,
    "acceptedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "VerticalPlanAcceptance_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "VerticalPlanAcceptance_product_orgRef_planRef_planVersion_sub_key" ON "VerticalPlanAcceptance"("product", "orgRef", "planRef", "planVersion", "sub");
CREATE INDEX "VerticalPlanAcceptance_sub_idx" ON "VerticalPlanAcceptance"("sub");

CREATE TABLE "CareFamilyGrant" (
    "id" TEXT NOT NULL,
    "ownerSub" TEXT NOT NULL,
    "memberSub" TEXT NOT NULL,
    "memberPhoneMasked" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "acceptedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CareFamilyGrant_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "CareFamilyGrant_ownerSub_status_idx" ON "CareFamilyGrant"("ownerSub", "status");
CREATE INDEX "CareFamilyGrant_memberSub_status_idx" ON "CareFamilyGrant"("memberSub", "status");
