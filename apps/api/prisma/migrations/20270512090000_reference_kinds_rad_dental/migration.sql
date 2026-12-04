-- Contracts 1.70.0: reference catalogue kinds for Kiorly Radiology (LOINC/RSNA Radiology Playbook) and Kiorly Dental (Kiorex-curated procedure list).
-- Widens the two kind checks (no row changes) and adds the two catalogue rows (configuration only, no content: the catalogues stay empty until the founder records the
-- dataset file and its licence check). Export stays off for both. Idempotent.
ALTER TABLE "ReferenceCatalogue" DROP CONSTRAINT IF EXISTS "ReferenceCatalogue_kind_chk";
ALTER TABLE "ReferenceCatalogue" ADD CONSTRAINT "ReferenceCatalogue_kind_chk" CHECK ("kind" IN ('DRUG_EG', 'LAB_LOINC', 'RAD_LOINC_PLAYBOOK', 'DENTAL_PROCEDURE_CURATED'));
ALTER TABLE "ReferenceImport" DROP CONSTRAINT IF EXISTS "ReferenceImport_kind_chk";
ALTER TABLE "ReferenceImport" ADD CONSTRAINT "ReferenceImport_kind_chk" CHECK ("kind" IN ('DRUG_EG', 'LAB_LOINC', 'RAD_LOINC_PLAYBOOK', 'DENTAL_PROCEDURE_CURATED'));

INSERT INTO "ReferenceCatalogue" ("id", "kind", "name", "nameAr", "attributionText", "exportAllowed", "updatedAt") VALUES
 ('rc_rad_loinc_playbook', 'RAD_LOINC_PLAYBOOK', 'Imaging procedures (LOINC/RSNA Radiology Playbook)', 'إجراءات التصوير الطبي (دليل الأشعة LOINC/RSNA)', 'This material contains content from LOINC (http://loinc.org). LOINC is copyright (c) Regenstrief Institute, Inc. and the Logical Observation Identifiers Names and Codes (LOINC) Committee and is available at no cost under the license at http://loinc.org/license. LOINC(R) is a registered United States trademark of Regenstrief Institute, Inc.
Radiology Playbook attributes (RadLex Playbook identifiers) are RadLex content of the Radiological Society of North America (RSNA), used under the RadLex licence (https://www.rsna.org/practice-tools/data-tools-and-standards/radlex-radiology-lexicon).', false, now()),
 ('rc_dental_procedure_curated', 'DENTAL_PROCEDURE_CURATED', 'Dental procedures (Kiorex curated list)', 'إجراءات طب الأسنان (قائمة كيوريكس)', 'Dental procedure list curated by Kiorex (codes KXD-). It is not CDT and not SNOMED CT. Record the procedure that was actually performed; the list is a naming aid, not a clinical or billing rule.', false, now())
ON CONFLICT ("kind") DO NOTHING;
