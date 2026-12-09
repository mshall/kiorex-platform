-- V4.1 Phase B1: durable EMPI persistence (ADR-097; additive). Identity attributes and mappings only, no clinical data.
-- All invariants are enforced by the database so they hold across replicas and concurrent workers.

CREATE TABLE "EmpiMaster" (
  "kupid"           TEXT PRIMARY KEY,
  "status"          TEXT NOT NULL DEFAULT 'ACTIVE',
  "mergedIntoKupid" TEXT REFERENCES "EmpiMaster"("kupid"),
  "createdAt"       TEXT NOT NULL,
  CONSTRAINT "EmpiMaster_kupid_fmt" CHECK ("kupid" ~ '^kupid_[A-Za-z0-9_-]{8,}$'),
  CONSTRAINT "EmpiMaster_status" CHECK ("status" IN ('ACTIVE','MERGED','SUSPENDED')),
  CONSTRAINT "EmpiMaster_merge_shape" CHECK (("status" = 'MERGED') = ("mergedIntoKupid" IS NOT NULL)),
  CONSTRAINT "EmpiMaster_no_self_merge" CHECK ("mergedIntoKupid" IS NULL OR "mergedIntoKupid" <> "kupid")
);

CREATE TABLE "EmpiMapping" (
  "mappingId"        TEXT PRIMARY KEY,
  "kupid"            TEXT NOT NULL REFERENCES "EmpiMaster"("kupid"),
  "orgRef"           TEXT NOT NULL,
  "localPatientRef"  TEXT NOT NULL,
  "status"           TEXT NOT NULL,
  "linkedAt"         TEXT NOT NULL,
  "assuranceAtLink"  TEXT NOT NULL,
  "matchOutcome"     TEXT NOT NULL,
  "resolutionState"  TEXT NOT NULL,
  "revokedAt"        TEXT,
  "revokeReason"     TEXT,
  "revokedBy"        TEXT,
  CONSTRAINT "EmpiMapping_status" CHECK ("status" IN ('ACTIVE','SUSPENDED','REVOKED')),
  CONSTRAINT "EmpiMapping_assurance" CHECK ("assuranceAtLink" IN ('IA3','IA4')),
  CONSTRAINT "EmpiMapping_refs" CHECK (length(btrim("orgRef")) > 0 AND length(btrim("localPatientRef")) > 0),
  CONSTRAINT "EmpiMapping_revoked_shape" CHECK ("status" <> 'REVOKED' OR ("revokedAt" IS NOT NULL AND length(btrim(coalesce("revokeReason",''))) > 0 AND length(btrim(coalesce("revokedBy",''))) > 0))
);
-- One open (ACTIVE or SUSPENDED) mapping per provider-local record; a suspended record cannot be silently remapped.
CREATE UNIQUE INDEX "EmpiMapping_one_open_per_local" ON "EmpiMapping"("orgRef","localPatientRef") WHERE "status" IN ('ACTIVE','SUSPENDED');
CREATE INDEX "EmpiMapping_kupid" ON "EmpiMapping"("kupid");

CREATE TABLE "EmpiDocumentBinding" (
  "documentId"      TEXT PRIMARY KEY,
  "kupid"           TEXT NOT NULL REFERENCES "EmpiMaster"("kupid"),
  "namespace"       TEXT NOT NULL,
  "documentType"    TEXT NOT NULL,
  "valueBlindIndex" TEXT NOT NULL,
  "issuingCountry"  TEXT,
  "validUntil"      TEXT,
  "revokedAt"       TEXT,
  CONSTRAINT "EmpiDocumentBinding_ns" CHECK ("namespace" ~ '^[A-Z]{2}:[A-Z0-9_]+$'),
  CONSTRAINT "EmpiDocumentBinding_value" CHECK (length(btrim("valueBlindIndex")) > 0)
);
-- At most one master per authoritative document within a namespace (blind index only, never raw ids).
CREATE UNIQUE INDEX "EmpiDocumentBinding_one_active" ON "EmpiDocumentBinding"("namespace","valueBlindIndex") WHERE "revokedAt" IS NULL;
CREATE INDEX "EmpiDocumentBinding_kupid" ON "EmpiDocumentBinding"("kupid");

CREATE TABLE "EmpiChallenge" (
  "challengeId" TEXT PRIMARY KEY,
  "kupid"       TEXT NOT NULL REFERENCES "EmpiMaster"("kupid"),
  "orgRef"      TEXT NOT NULL,
  "purpose"     TEXT NOT NULL,
  "audience"    TEXT NOT NULL,
  "tokenHash"   TEXT,
  "expiresAt"   TEXT NOT NULL,
  "consumedAt"  TEXT,
  "revokedAt"   TEXT
);

CREATE TABLE "EmpiMergeLineage" (
  "mergeId"       TEXT PRIMARY KEY,
  "sourceKupid"   TEXT NOT NULL REFERENCES "EmpiMaster"("kupid"),
  "survivorKupid" TEXT NOT NULL REFERENCES "EmpiMaster"("kupid"),
  "at"            TEXT NOT NULL,
  "operatorRef"   TEXT NOT NULL,
  "approverRef"   TEXT NOT NULL,
  "reason"        TEXT NOT NULL,
  "undoneAt"      TEXT,
  "undoneBy"      TEXT,
  "undoReason"    TEXT,
  CONSTRAINT "EmpiMergeLineage_distinct" CHECK ("sourceKupid" <> "survivorKupid"),
  CONSTRAINT "EmpiMergeLineage_maker_checker" CHECK ("operatorRef" <> "approverRef" AND length(btrim("reason")) > 0)
);
-- A source can have only one live (not undone) merge.
CREATE UNIQUE INDEX "EmpiMergeLineage_one_live_per_source" ON "EmpiMergeLineage"("sourceKupid") WHERE "undoneAt" IS NULL;

CREATE TABLE "EmpiAudit" (
  "id"          BIGSERIAL PRIMARY KEY,
  "at"          TEXT NOT NULL,
  "action"      TEXT NOT NULL,
  "kupid"       TEXT,
  "refId"       TEXT,
  "operatorRef" TEXT,
  "approverRef" TEXT,
  "reason"      TEXT
);
-- Append-only: no update or delete.
CREATE FUNCTION "empi_audit_immutable"() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'EmpiAudit is append-only'; END $$;
CREATE TRIGGER "EmpiAudit_no_update" BEFORE UPDATE OR DELETE ON "EmpiAudit" FOR EACH ROW EXECUTE FUNCTION "empi_audit_immutable"();
