-- V4.2 Wave 1 item 4/5: operational EMPI service. Additive. Server-held assurance evidence + maker-checker merge proposals.
-- Evidence is written only by the service from the authenticated actor and the server clock; callers never supply a verifier, time or level.

CREATE TABLE "EmpiVerifierSource" (
  "sourceRef"    TEXT PRIMARY KEY,
  "allowedKinds" TEXT[] NOT NULL,
  "status"       TEXT NOT NULL DEFAULT 'ACTIVE',
  "createdAt"    TEXT NOT NULL,
  CONSTRAINT "EmpiVerifierSource_status" CHECK ("status" IN ('ACTIVE','DISABLED')),
  CONSTRAINT "EmpiVerifierSource_kinds" CHECK (cardinality("allowedKinds") > 0)
);

CREATE TABLE "EmpiEvidence" (
  "evidenceId"   TEXT PRIMARY KEY,
  "kupid"        TEXT NOT NULL REFERENCES "EmpiMaster"("kupid"),
  "kind"         TEXT NOT NULL,
  "sourceRef"    TEXT NOT NULL REFERENCES "EmpiVerifierSource"("sourceRef"),
  "method"       TEXT NOT NULL,
  "verifierSub"  TEXT NOT NULL,
  "holderBound"  BOOLEAN NOT NULL DEFAULT FALSE,
  "verifiedAt"   TEXT NOT NULL,
  "validUntil"   TEXT,
  "revokedAt"    TEXT,
  "revokedBy"    TEXT,
  "revokeReason" TEXT,
  CONSTRAINT "EmpiEvidence_kind" CHECK ("kind" IN ('self_reported','contact_otp','account_authenticated','document_captured','document_examined','document_authenticated','holder_verified_in_person','authoritative_electronic','fraud_controls_passed')),
  CONSTRAINT "EmpiEvidence_expiry_after" CHECK ("validUntil" IS NULL OR "validUntil" > "verifiedAt"),
  CONSTRAINT "EmpiEvidence_revoke_shape" CHECK (("revokedAt" IS NULL) = ("revokedBy" IS NULL AND "revokeReason" IS NULL) OR ("revokedAt" IS NOT NULL AND "revokedBy" IS NOT NULL AND "revokeReason" IS NOT NULL))
);
CREATE INDEX "EmpiEvidence_kupid_idx" ON "EmpiEvidence"("kupid");

CREATE TABLE "EmpiMergeProposal" (
  "proposalId"   TEXT PRIMARY KEY,
  "kind"         TEXT NOT NULL DEFAULT 'MERGE',
  "targetMergeId" TEXT,
  "sourceKupid"  TEXT NOT NULL REFERENCES "EmpiMaster"("kupid"),
  "survivorKupid" TEXT NOT NULL REFERENCES "EmpiMaster"("kupid"),
  "makerSub"     TEXT NOT NULL,
  "reason"       TEXT NOT NULL,
  "status"       TEXT NOT NULL DEFAULT 'PROPOSED',
  "checkerSub"   TEXT,
  "decidedAt"    TEXT,
  "mergeId"      TEXT,
  "createdAt"    TEXT NOT NULL,
  CONSTRAINT "EmpiMergeProposal_kind" CHECK ("kind" IN ('MERGE','UNMERGE') AND ("kind" = 'UNMERGE') = ("targetMergeId" IS NOT NULL)),
  CONSTRAINT "EmpiMergeProposal_status" CHECK ("status" IN ('PROPOSED','APPROVED','REJECTED','WITHDRAWN','SUPERSEDED')),
  CONSTRAINT "EmpiMergeProposal_distinct" CHECK ("sourceKupid" <> "survivorKupid"),
  CONSTRAINT "EmpiMergeProposal_maker_checker" CHECK ("checkerSub" IS NULL OR "checkerSub" <> "makerSub"),
  CONSTRAINT "EmpiMergeProposal_reason" CHECK (length(btrim("reason")) > 0)
);
CREATE UNIQUE INDEX "EmpiMergeProposal_one_open_per_source" ON "EmpiMergeProposal"("sourceKupid") WHERE "status" = 'PROPOSED';
