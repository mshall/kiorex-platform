-- V4.3 items 15-16: which master identity belongs to a signed-in person (or their dependant), and provider link requests awaiting that person's
-- confirmation. Additive. Identity references only, no clinical data.

CREATE TABLE "EmpiSubject" (
  "subjectKey"  TEXT PRIMARY KEY,
  "subjectSub"  TEXT NOT NULL,
  "dependantId" TEXT,
  "kupid"       TEXT NOT NULL UNIQUE REFERENCES "EmpiMaster"("kupid"),
  "createdAt"   TEXT NOT NULL
);
CREATE INDEX "EmpiSubject_sub_idx" ON "EmpiSubject"("subjectSub");

CREATE TABLE "EmpiLinkRequest" (
  "requestId"       TEXT PRIMARY KEY,
  "jti"             TEXT NOT NULL UNIQUE,
  "subjectSub"      TEXT NOT NULL,
  "dependantId"     TEXT,
  "orgRef"          TEXT NOT NULL,
  "product"         TEXT NOT NULL,
  "providerOrgId"   TEXT NOT NULL,
  "localPatientRef" TEXT NOT NULL,
  "status"          TEXT NOT NULL DEFAULT 'PENDING',
  "mappingId"       TEXT,
  "createdAt"       TEXT NOT NULL,
  "expiresAt"       TEXT NOT NULL,
  "decidedAt"       TEXT,
  CONSTRAINT "EmpiLinkRequest_status" CHECK ("status" IN ('PENDING','APPROVED','DENIED'))
);
CREATE INDEX "EmpiLinkRequest_sub_idx" ON "EmpiLinkRequest"("subjectSub","status");
