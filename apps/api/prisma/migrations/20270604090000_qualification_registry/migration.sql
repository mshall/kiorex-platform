-- V4.3 sections 89-90: device compatibility registry and integration evidence. Additive.
CREATE TABLE "DeviceModel" (
  "id" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "manufacturer" TEXT NOT NULL,
  "model" TEXT NOT NULL,
  "firmware" TEXT NOT NULL DEFAULT '',
  "protocol" TEXT NOT NULL,
  "capabilities" TEXT[],
  "configuration" TEXT,
  "knownLimitations" TEXT,
  "productVersions" TEXT[],
  "createdBy" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "DeviceModel_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "DeviceModel_manufacturer_model_firmware_key" ON "DeviceModel"("manufacturer","model","firmware");

CREATE TABLE "IntegrationProfile" (
  "integrationKey" TEXT NOT NULL,
  "ownerRef" TEXT NOT NULL,
  "knownLimitations" TEXT,
  "updatedBy" TEXT NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "IntegrationProfile_pkey" PRIMARY KEY ("integrationKey")
);

CREATE TABLE "QualificationEvidence" (
  "id" TEXT NOT NULL,
  "subjectKind" TEXT NOT NULL,
  "subjectRef" TEXT NOT NULL,
  "level" TEXT NOT NULL,
  "environment" TEXT NOT NULL,
  "evidenceRef" TEXT NOT NULL,
  "note" TEXT,
  "recordedBy" TEXT NOT NULL,
  "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "approvedBy" TEXT,
  "approvedAt" TIMESTAMP(3),
  "revokedBy" TEXT,
  "revokedAt" TIMESTAMP(3),
  CONSTRAINT "QualificationEvidence_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "QualificationEvidence_kind" CHECK ("subjectKind" IN ('DEVICE','INTEGRATION')),
  CONSTRAINT "QualificationEvidence_second_person" CHECK ("approvedBy" IS NULL OR "approvedBy" <> "recordedBy")
);
CREATE INDEX "QualificationEvidence_subjectKind_subjectRef_idx" ON "QualificationEvidence"("subjectKind","subjectRef");
