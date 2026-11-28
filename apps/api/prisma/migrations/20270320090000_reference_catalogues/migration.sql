-- Reference catalogues (ADR-063): national medicines (Egyptian Drug Authority) and lab tests (LOINC). ADDITIVE: new tables only, no row of any existing table changes.
-- The two catalogue rows below are configuration (name, attribution), NOT content: the catalogues start with ZERO items and stay empty until a super admin imports a file and a second super admin approves it.
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- CreateTable
CREATE TABLE "ReferenceCatalogue" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameAr" TEXT,
    "licenceCode" TEXT,
    "attributionText" TEXT NOT NULL,
    "exportAllowed" BOOLEAN NOT NULL DEFAULT false,
    "currentSnapshotSeq" INTEGER NOT NULL DEFAULT 0,
    "asOf" DATE,
    "sourceName" TEXT,
    "sourceVersion" TEXT,
    "itemCount" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ReferenceCatalogue_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReferenceImport" (
    "id" TEXT NOT NULL,
    "catalogueId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "mode" TEXT NOT NULL DEFAULT 'FULL',
    "restoreOfSeq" INTEGER,
    "fileName" TEXT,
    "fileSha256" TEXT,
    "fileBytes" INTEGER,
    "rowCount" INTEGER NOT NULL DEFAULT 0,
    "sourceName" TEXT NOT NULL,
    "licenceCode" TEXT NOT NULL,
    "licenceEvidenceRef" TEXT NOT NULL,
    "sourceAsOf" DATE NOT NULL,
    "sourceVersion" TEXT,
    "note" TEXT,
    "mapping" JSONB,
    "errorCount" INTEGER NOT NULL DEFAULT 0,
    "warningCount" INTEGER NOT NULL DEFAULT 0,
    "warningsAcknowledged" BOOLEAN NOT NULL DEFAULT false,
    "distinctValues" JSONB,
    "diffSummary" JSONB,
    "createdBy" TEXT NOT NULL,
    "createdByEmail" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "submittedAt" TIMESTAMP(3),
    "decidedBy" TEXT,
    "decidedAt" TIMESTAMP(3),
    "decisionNote" TEXT,
    "appliedSnapshotSeq" INTEGER,

    CONSTRAINT "ReferenceImport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReferenceImportRow" (
    "importId" TEXT NOT NULL,
    "rowNo" INTEGER NOT NULL,
    "itemKey" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "nameAr" TEXT,
    "subtitle" TEXT,
    "form" TEXT,
    "groupKey" TEXT,
    "lifecycle" TEXT,
    "sortKey" TEXT NOT NULL,
    "searchText" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "rowHash" TEXT NOT NULL,

    CONSTRAINT "ReferenceImportRow_pkey" PRIMARY KEY ("importId","rowNo")
);

-- CreateTable
CREATE TABLE "ReferenceImportIssue" (
    "id" SERIAL NOT NULL,
    "importId" TEXT NOT NULL,
    "rowNo" INTEGER,
    "severity" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "message" TEXT NOT NULL,

    CONSTRAINT "ReferenceImportIssue_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReferenceItem" (
    "id" TEXT NOT NULL,
    "catalogueId" TEXT NOT NULL,
    "itemKey" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "status" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "nameAr" TEXT,
    "subtitle" TEXT,
    "form" TEXT,
    "groupKey" TEXT,
    "lifecycle" TEXT,
    "sortKey" TEXT NOT NULL,
    "searchText" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "rowHash" TEXT NOT NULL,
    "importId" TEXT NOT NULL,
    "snapshotSeq" INTEGER NOT NULL,
    "effectiveFrom" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "effectiveTo" TIMESTAMP(3),
    "isCurrent" BOOLEAN NOT NULL DEFAULT true,
    "sourceName" TEXT NOT NULL,
    "sourceAsOf" DATE NOT NULL,
    "sourceVersion" TEXT,
    "licenceCode" TEXT NOT NULL,

    CONSTRAINT "ReferenceItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ReferenceCatalogue_kind_key" ON "ReferenceCatalogue"("kind");

-- CreateIndex
CREATE INDEX "ReferenceImport_catalogueId_status_idx" ON "ReferenceImport"("catalogueId", "status");

-- CreateIndex
CREATE INDEX "ReferenceImport_createdAt_idx" ON "ReferenceImport"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "ReferenceImportRow_importId_itemKey_key" ON "ReferenceImportRow"("importId", "itemKey");

-- CreateIndex
CREATE INDEX "ReferenceImportIssue_importId_severity_idx" ON "ReferenceImportIssue"("importId", "severity");

-- CreateIndex
CREATE INDEX "ReferenceItem_catalogueId_snapshotSeq_idx" ON "ReferenceItem"("catalogueId", "snapshotSeq");

-- CreateIndex
CREATE INDEX "ReferenceItem_importId_idx" ON "ReferenceItem"("importId");

-- CreateIndex
CREATE UNIQUE INDEX "ReferenceItem_catalogueId_itemKey_version_key" ON "ReferenceItem"("catalogueId", "itemKey", "version");


-- ───────────── constraints ─────────────
ALTER TABLE "ReferenceCatalogue" ADD CONSTRAINT "ReferenceCatalogue_kind_chk" CHECK ("kind" IN ('DRUG_EG', 'LAB_LOINC'));
ALTER TABLE "ReferenceImport" ADD CONSTRAINT "ReferenceImport_kind_chk" CHECK ("kind" IN ('DRUG_EG', 'LAB_LOINC'));
ALTER TABLE "ReferenceImport" ADD CONSTRAINT "ReferenceImport_status_chk" CHECK ("status" IN ('DRAFT', 'VALIDATED', 'PENDING_APPROVAL', 'APPLIED', 'REJECTED', 'CANCELLED', 'SUPERSEDED'));
ALTER TABLE "ReferenceImport" ADD CONSTRAINT "ReferenceImport_mode_chk" CHECK ("mode" IN ('FULL', 'DELTA'));
ALTER TABLE "ReferenceImport" ADD CONSTRAINT "ReferenceImport_evidence_chk" CHECK (char_length(btrim("licenceEvidenceRef")) >= 5);
-- maker-checker: the person who approves or rejects is never the maker (a cancellation is the maker's own act)
ALTER TABLE "ReferenceImport" ADD CONSTRAINT "ReferenceImport_two_person" CHECK ("decidedBy" IS NULL OR "status" = 'CANCELLED' OR "decidedBy" <> "createdBy");
ALTER TABLE "ReferenceImport" ADD CONSTRAINT "ReferenceImport_cancel_chk" CHECK ("status" <> 'CANCELLED' OR "decidedBy" = "createdBy");
ALTER TABLE "ReferenceImport" ADD CONSTRAINT "ReferenceImport_decided_chk" CHECK (("status" IN ('APPLIED', 'REJECTED', 'CANCELLED', 'SUPERSEDED')) = ("decidedBy" IS NOT NULL));
ALTER TABLE "ReferenceImportIssue" ADD CONSTRAINT "ReferenceImportIssue_severity_chk" CHECK ("severity" IN ('ERROR', 'WARNING'));
ALTER TABLE "ReferenceItem" ADD CONSTRAINT "ReferenceItem_status_chk" CHECK ("status" IN ('ACTIVE', 'WITHDRAWN'));
ALTER TABLE "ReferenceItem" ADD CONSTRAINT "ReferenceItem_current_chk" CHECK (("isCurrent" = true) = ("effectiveTo" IS NULL));

-- one current version per item; list, feed and search indexes live on the current rows only
CREATE UNIQUE INDEX "ReferenceItem_one_current" ON "ReferenceItem"("catalogueId", "itemKey") WHERE "isCurrent";
CREATE INDEX "ReferenceItem_list_idx" ON "ReferenceItem"("catalogueId", "sortKey", "itemKey") WHERE "isCurrent";
CREATE INDEX "ReferenceItem_code_idx" ON "ReferenceItem"("catalogueId", "code") WHERE "isCurrent";
CREATE INDEX "ReferenceItem_search_trgm" ON "ReferenceItem" USING gin ("searchText" gin_trgm_ops) WHERE "isCurrent";

-- ───────────── append-only guards ─────────────
-- an item version never changes and is never deleted; the only allowed update closes the version (effectiveTo set, isCurrent false)
CREATE OR REPLACE FUNCTION kiorly_reference_item_guard() RETURNS trigger AS $$
DECLARE n "ReferenceItem";
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'ReferenceItem is append-only: a version is never deleted'; END IF;
  n := NEW; n."effectiveTo" := OLD."effectiveTo"; n."isCurrent" := OLD."isCurrent";
  IF n IS DISTINCT FROM OLD THEN RAISE EXCEPTION 'ReferenceItem is append-only: only closing a version (effectiveTo, isCurrent) may change'; END IF;
  IF OLD."isCurrent" = false THEN RAISE EXCEPTION 'ReferenceItem is append-only: a closed version never changes'; END IF;
  RETURN NEW;
END; $$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS kiorly_reference_item_guard ON "ReferenceItem";
CREATE TRIGGER kiorly_reference_item_guard BEFORE UPDATE OR DELETE ON "ReferenceItem" FOR EACH ROW EXECUTE FUNCTION kiorly_reference_item_guard();

-- an import is history once it is submitted: only DRAFT and VALIDATED rows may be deleted, a decided import never changes except APPLIED -> SUPERSEDED
CREATE OR REPLACE FUNCTION kiorly_reference_import_guard() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.status NOT IN ('DRAFT', 'VALIDATED') THEN RAISE EXCEPTION 'ReferenceImport is history once submitted: it is never deleted'; END IF;
    RETURN OLD;
  END IF;
  IF OLD.status IN ('REJECTED', 'CANCELLED', 'SUPERSEDED') THEN RAISE EXCEPTION 'ReferenceImport is append-only: a decided import never changes'; END IF;
  IF OLD.status = 'APPLIED' AND NEW.status <> 'SUPERSEDED' THEN RAISE EXCEPTION 'ReferenceImport is append-only: an applied import only becomes SUPERSEDED'; END IF;
  IF NEW."catalogueId" <> OLD."catalogueId" OR NEW.kind <> OLD.kind OR NEW."sourceName" <> OLD."sourceName" OR NEW."licenceCode" <> OLD."licenceCode"
     OR NEW."licenceEvidenceRef" <> OLD."licenceEvidenceRef" OR NEW."sourceAsOf" <> OLD."sourceAsOf" OR NEW."createdBy" <> OLD."createdBy" OR NEW."createdAt" <> OLD."createdAt" THEN
    RAISE EXCEPTION 'ReferenceImport: provenance fields never change';
  END IF;
  RETURN NEW;
END; $$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS kiorly_reference_import_guard ON "ReferenceImport";
CREATE TRIGGER kiorly_reference_import_guard BEFORE UPDATE OR DELETE ON "ReferenceImport" FOR EACH ROW EXECUTE FUNCTION kiorly_reference_import_guard();

-- ───────────── the two catalogues (configuration, no content) ─────────────
-- Draft wording: the EDA attribution and disclaimer are pending counsel review (launch guide LG-REF-04). The LOINC notice is the licence text, verbatim.
INSERT INTO "ReferenceCatalogue" ("id", "kind", "name", "nameAr", "attributionText", "exportAllowed", "updatedAt") VALUES
 ('rc_drug_eg', 'DRUG_EG', 'Registered medicines (Egyptian Drug Authority)', 'المستحضرات الدوائية المسجلة (هيئة الدواء المصرية)',
  'Source: registered products as published by the Egyptian Drug Authority (EDA), shown as of the date recorded with each import. Registration data does not prove that a given pack is genuine and is not a clearance to dispense. Always confirm the product and its price on the pack and in the official EDA search.', false, CURRENT_TIMESTAMP),
 ('rc_lab_loinc', 'LAB_LOINC', 'Laboratory tests (LOINC)', 'الفحوص المعملية (LOINC)',
  'This material contains content from LOINC (http://loinc.org). LOINC is copyright (c) Regenstrief Institute, Inc. and the Logical Observation Identifiers Names and Codes (LOINC) Committee and is available at no cost under the license at http://loinc.org/license. LOINC(R) is a registered United States trademark of Regenstrief Institute, Inc.', true, CURRENT_TIMESTAMP)
ON CONFLICT ("id") DO NOTHING;
