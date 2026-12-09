-- V4.2 patient experience: Customer Resolution Center, care loops, medication reminders. Additive only. Flags kiorex.resolution_center and
-- kiorex.patient_care_hub are launch-locked OFF.
CREATE TABLE "ResolutionCase" (
  "id" TEXT PRIMARY KEY,
  "sub" TEXT NOT NULL,
  "lane" TEXT NOT NULL CHECK ("lane" IN ('ORDINARY','CLINICAL_SAFETY','PRIVACY','SECURITY','IDENTITY','FINANCIAL')),
  "severity" TEXT NOT NULL CHECK ("severity" IN ('LOW','MEDIUM','HIGH','CRITICAL')),
  "category" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'OPEN' CHECK ("status" IN ('OPEN','IN_PROGRESS','AWAITING_APPROVAL','RESOLVED','VERIFIED')),
  "summaryEnc" TEXT NOT NULL,
  "subjectKind" TEXT,
  "subjectRef" TEXT,
  "ownerRole" TEXT NOT NULL,
  "ownerSub" TEXT,
  "ackDueAt" TIMESTAMP(3) NOT NULL,
  "resolveDueAt" TIMESTAMP(3) NOT NULL,
  "acknowledgedAt" TIMESTAMP(3),
  "escalatedAt" TIMESTAMP(3),
  "outcomeEnc" TEXT,
  "proposedBy" TEXT,
  "approvedBy" TEXT,
  "approvedAt" TIMESTAMP(3),
  "resolvedAt" TIMESTAMP(3),
  "verifiedAt" TIMESTAMP(3),
  "reopenCount" INTEGER NOT NULL DEFAULT 0,
  "sourceKey" TEXT,
  "version" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ResolutionCase_resolved_has_outcome" CHECK ("status" NOT IN ('RESOLVED','VERIFIED') OR ("outcomeEnc" IS NOT NULL AND "proposedBy" IS NOT NULL AND "resolvedAt" IS NOT NULL)),
  CONSTRAINT "ResolutionCase_sensitive_needs_second_person" CHECK ("lane" = 'ORDINARY' OR "status" NOT IN ('RESOLVED','VERIFIED') OR ("approvedBy" IS NOT NULL AND "approvedBy" <> "proposedBy"))
);
CREATE UNIQUE INDEX "ResolutionCase_sourceKey_key" ON "ResolutionCase"("sourceKey");
CREATE INDEX "ResolutionCase_sub_createdAt_idx" ON "ResolutionCase"("sub","createdAt");
CREATE INDEX "ResolutionCase_lane_status_resolveDueAt_idx" ON "ResolutionCase"("lane","status","resolveDueAt");

CREATE TABLE "ResolutionCaseEvent" (
  "id" TEXT PRIMARY KEY,
  "caseId" TEXT NOT NULL REFERENCES "ResolutionCase"("id") ON DELETE RESTRICT,
  "type" TEXT NOT NULL,
  "actorKind" TEXT NOT NULL CHECK ("actorKind" IN ('PATIENT','STAFF','SYSTEM')),
  "actorSub" TEXT,
  "noteEnc" TEXT,
  "patientVisible" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "ResolutionCaseEvent_caseId_createdAt_idx" ON "ResolutionCaseEvent"("caseId","createdAt");

CREATE TABLE "ResolutionEvidence" (
  "id" TEXT PRIMARY KEY,
  "caseId" TEXT NOT NULL REFERENCES "ResolutionCase"("id") ON DELETE RESTRICT,
  "kind" TEXT NOT NULL,
  "ref" TEXT NOT NULL,
  "sha256" TEXT CHECK ("sha256" IS NULL OR "sha256" ~ '^[a-f0-9]{64}$'),
  "addedBy" TEXT NOT NULL,
  "addedKind" TEXT NOT NULL CHECK ("addedKind" IN ('PATIENT','STAFF')),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "ResolutionEvidence_caseId_idx" ON "ResolutionEvidence"("caseId");

CREATE FUNCTION kx_resolution_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION '% is append-only', TG_TABLE_NAME USING ERRCODE = 'restrict_violation'; END $$;
CREATE TRIGGER "ResolutionCaseEvent_append_only" BEFORE UPDATE OR DELETE ON "ResolutionCaseEvent" FOR EACH ROW EXECUTE FUNCTION kx_resolution_append_only();
CREATE TRIGGER "ResolutionEvidence_append_only" BEFORE UPDATE OR DELETE ON "ResolutionEvidence" FOR EACH ROW EXECUTE FUNCTION kx_resolution_append_only();

CREATE TABLE "PatientCareLoop" (
  "id" TEXT PRIMARY KEY,
  "sub" TEXT NOT NULL,
  "dependantId" TEXT,
  "kind" TEXT NOT NULL,
  "sourceId" TEXT NOT NULL,
  "owner" TEXT NOT NULL CHECK ("owner" IN ('PATIENT','PROVIDER','KIOREX_OPS')),
  "dueAt" TIMESTAMP(3) NOT NULL,
  "escalateAt" TIMESTAMP(3),
  "status" TEXT NOT NULL DEFAULT 'OPEN' CHECK ("status" IN ('OPEN','ESCALATED','CLOSED')),
  "caseId" TEXT REFERENCES "ResolutionCase"("id") ON DELETE RESTRICT,
  "firstSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "closedAt" TIMESTAMP(3),
  "closedReason" TEXT,
  CONSTRAINT "PatientCareLoop_escalated_has_case" CHECK ("status" <> 'ESCALATED' OR "caseId" IS NOT NULL)
);
CREATE UNIQUE INDEX "PatientCareLoop_sub_kind_sourceId_key" ON "PatientCareLoop"("sub","kind","sourceId");
CREATE INDEX "PatientCareLoop_status_escalateAt_idx" ON "PatientCareLoop"("status","escalateAt");

CREATE TABLE "MedicationReminder" (
  "id" TEXT PRIMARY KEY,
  "sub" TEXT NOT NULL,
  "dependantId" TEXT,
  "nameEnc" TEXT NOT NULL,
  "times" TEXT[] NOT NULL CHECK (cardinality("times") BETWEEN 1 AND 6),
  "startsOn" DATE NOT NULL,
  "endsOn" DATE,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "MedicationReminder_dates" CHECK ("endsOn" IS NULL OR "endsOn" >= "startsOn")
);
CREATE INDEX "MedicationReminder_sub_active_idx" ON "MedicationReminder"("sub","active");
