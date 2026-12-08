-- Surgical Care & Medical Travel (programme 2026-12-08). Additive only.
-- Domain orchestration lives in Kiorex; Clinic Operation remains provider SoR for local procedures.
-- Flags kiorex.surgical_care / kiorex.surgical_travel stay launch-locked OFF.

CREATE TABLE "SurgicalProcedure" (
    "id" TEXT NOT NULL,
    "procedureId" TEXT NOT NULL,
    "specialty" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "nameAr" TEXT NOT NULL,
    "descriptionEn" TEXT NOT NULL DEFAULT '',
    "descriptionAr" TEXT NOT NULL DEFAULT '',
    "complexity" TEXT NOT NULL DEFAULT 'MODERATE',
    "publicationStatus" TEXT NOT NULL DEFAULT 'DRAFT',
    "marketsEnabled" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "categoryApprovedByMarket" JSONB NOT NULL DEFAULT '{}',
    "facilityRequirements" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "privilegeRequirements" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "clinicalReviewBy" TEXT,
    "clinicalReviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SurgicalProcedure_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "SurgicalProcedure_procedureId_key" ON "SurgicalProcedure"("procedureId");
CREATE INDEX "SurgicalProcedure_specialty_publicationStatus_idx" ON "SurgicalProcedure"("specialty", "publicationStatus");

CREATE TABLE "SurgicalCase" (
    "id" TEXT NOT NULL,
    "market" TEXT NOT NULL DEFAULT 'EG',
    "patientSub" TEXT,
    "patientDisplayRef" TEXT,
    "procedureId" TEXT,
    "operatingModel" TEXT NOT NULL DEFAULT 'MEDICAL_ONLY',
    "journeyStatus" TEXT NOT NULL DEFAULT 'INQUIRY_CREATED',
    "domainStates" JSONB NOT NULL DEFAULT '{}',
    "coordinatorRef" TEXT,
    "facilityRef" TEXT,
    "clinicianRef" TEXT,
    "clinicalConsentRecorded" BOOLEAN NOT NULL DEFAULT false,
    "medicalReadiness" TEXT NOT NULL DEFAULT 'NOT_STARTED',
    "preferredLanguage" TEXT NOT NULL DEFAULT 'ar',
    "intakeJson" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SurgicalCase_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "SurgicalCase_market_journeyStatus_idx" ON "SurgicalCase"("market", "journeyStatus");
CREATE INDEX "SurgicalCase_coordinatorRef_idx" ON "SurgicalCase"("coordinatorRef");
CREATE INDEX "SurgicalCase_patientSub_idx" ON "SurgicalCase"("patientSub");

CREATE TABLE "SurgicalPackageTemplate" (
    "id" TEXT NOT NULL,
    "templateId" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "operatingModel" TEXT NOT NULL,
    "market" TEXT NOT NULL DEFAULT 'EG',
    "procedureId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "currency" TEXT NOT NULL DEFAULT 'EGP',
    "componentsJson" JSONB NOT NULL DEFAULT '[]',
    "immutable" BOOLEAN NOT NULL DEFAULT false,
    "validFrom" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "validTo" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SurgicalPackageTemplate_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "SurgicalPackageTemplate_templateId_version_key" ON "SurgicalPackageTemplate"("templateId", "version");
CREATE INDEX "SurgicalPackageTemplate_market_status_idx" ON "SurgicalPackageTemplate"("market", "status");

CREATE TABLE "SurgicalQuotation" (
    "id" TEXT NOT NULL,
    "quotationId" TEXT NOT NULL,
    "caseId" TEXT NOT NULL,
    "templateId" TEXT NOT NULL,
    "templateVersion" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "currency" TEXT NOT NULL DEFAULT 'EGP',
    "patientPayableMinor" INTEGER NOT NULL DEFAULT 0,
    "depositRequiredMinor" INTEGER NOT NULL DEFAULT 0,
    "linesJson" JSONB NOT NULL DEFAULT '[]',
    "frozen" BOOLEAN NOT NULL DEFAULT false,
    "medicalApprovalBy" TEXT,
    "validUntil" TIMESTAMP(3),
    "issuedAt" TIMESTAMP(3),
    "acceptedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SurgicalQuotation_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "SurgicalQuotation_quotationId_key" ON "SurgicalQuotation"("quotationId");
CREATE INDEX "SurgicalQuotation_caseId_status_idx" ON "SurgicalQuotation"("caseId", "status");

CREATE TABLE "SurgicalTravelReservation" (
    "id" TEXT NOT NULL,
    "caseId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "partnerId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'REQUESTED',
    "mode" TEXT NOT NULL DEFAULT 'MANUAL',
    "payloadJson" JSONB NOT NULL DEFAULT '{}',
    "confirmationRef" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SurgicalTravelReservation_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "SurgicalTravelReservation_caseId_kind_idx" ON "SurgicalTravelReservation"("caseId", "kind");
