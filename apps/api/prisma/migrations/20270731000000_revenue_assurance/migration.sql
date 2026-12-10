-- CreateTable
CREATE TABLE "RaCase" (
    "caseId" TEXT NOT NULL,
    "externalRef" TEXT NOT NULL,
    "market" TEXT NOT NULL,
    "agencyRef" TEXT,
    "openedBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RaCase_pkey" PRIMARY KEY ("caseId")
);

-- CreateTable
CREATE TABLE "RaAttribution" (
    "id" TEXT NOT NULL,
    "caseId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "source" TEXT NOT NULL,
    "originatingOrgRef" TEXT,
    "channel" TEXT,
    "campaignRef" TEXT,
    "authoritativeAt" TIMESTAMP(3) NOT NULL,
    "evidenceSource" TEXT NOT NULL,
    "evidenceRef" TEXT NOT NULL,
    "agreementKey" TEXT,
    "policyId" TEXT,
    "windowDays" INTEGER,
    "windowEndsAt" TIMESTAMP(3),
    "status" TEXT NOT NULL,
    "reason" TEXT,
    "recordedBy" TEXT NOT NULL,
    "approvedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RaAttribution_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RaAttributionCorrection" (
    "id" TEXT NOT NULL,
    "caseId" TEXT NOT NULL,
    "fromVersion" INTEGER NOT NULL,
    "proposedSource" TEXT NOT NULL,
    "proposedOrgRef" TEXT,
    "reason" TEXT NOT NULL,
    "evidenceRef" TEXT NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'PENDING',
    "requestedBy" TEXT NOT NULL,
    "decidedBy" TEXT,
    "decidedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RaAttributionCorrection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RaAttributionPolicy" (
    "id" TEXT NOT NULL,
    "market" TEXT NOT NULL,
    "partnerRef" TEXT,
    "serviceCategory" TEXT,
    "caseType" TEXT,
    "source" TEXT,
    "agreementKey" TEXT,
    "windowDays" INTEGER NOT NULL,
    "effectiveFrom" TIMESTAMP(3) NOT NULL,
    "effectiveTo" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "legalApprovalRef" TEXT,
    "createdBy" TEXT NOT NULL,
    "approvedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RaAttributionPolicy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RaAgreement" (
    "id" TEXT NOT NULL,
    "agreementKey" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "providerPartyRef" TEXT NOT NULL,
    "payerPartyRef" TEXT NOT NULL,
    "partnerKind" TEXT NOT NULL,
    "market" TEXT NOT NULL,
    "currency" TEXT NOT NULL,
    "feeType" TEXT NOT NULL,
    "coveredSources" TEXT[],
    "coveredProcedures" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "basisComponents" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "terms" JSONB NOT NULL,
    "signedDocumentRef" TEXT NOT NULL,
    "signedDocumentHash" TEXT NOT NULL,
    "legalApprovalRef" TEXT,
    "effectiveFrom" TIMESTAMP(3) NOT NULL,
    "effectiveTo" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "createdBy" TEXT NOT NULL,
    "approvedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RaAgreement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RaContractSnapshot" (
    "id" TEXT NOT NULL,
    "caseId" TEXT NOT NULL,
    "quotationId" TEXT NOT NULL,
    "quotationRevision" INTEGER NOT NULL,
    "agreementKey" TEXT NOT NULL,
    "agreementVersion" INTEGER NOT NULL,
    "attributionVersion" INTEGER NOT NULL,
    "terms" JSONB NOT NULL,
    "hash" TEXT NOT NULL,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RaContractSnapshot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RaEvidence" (
    "id" TEXT NOT NULL,
    "caseId" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "sourceKind" TEXT NOT NULL,
    "sourceOrgRef" TEXT,
    "originRef" TEXT NOT NULL,
    "claim" TEXT NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "evidenceRef" TEXT NOT NULL,
    "supersedesId" TEXT,
    "revoked" BOOLEAN NOT NULL DEFAULT false,
    "actorSub" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RaEvidence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RaExistingPatientClaim" (
    "id" TEXT NOT NULL,
    "caseId" TEXT NOT NULL,
    "claimantOrgRef" TEXT NOT NULL,
    "relationshipSince" TIMESTAMP(3) NOT NULL,
    "evidenceKind" TEXT NOT NULL,
    "evidenceRef" TEXT NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'PENDING',
    "requestedBy" TEXT NOT NULL,
    "decidedBy" TEXT,
    "decidedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RaExistingPatientClaim_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RaFee" (
    "id" TEXT NOT NULL,
    "caseId" TEXT NOT NULL,
    "agreementKey" TEXT NOT NULL,
    "snapshotId" TEXT NOT NULL,
    "payerPartyRef" TEXT NOT NULL,
    "providerPartyRef" TEXT NOT NULL,
    "currency" TEXT NOT NULL,
    "basisMinor" INTEGER NOT NULL,
    "amountMinor" INTEGER NOT NULL,
    "state" TEXT NOT NULL,
    "collectedMinor" INTEGER NOT NULL DEFAULT 0,
    "invoiceRef" TEXT,
    "dueAt" TIMESTAMP(3),
    "preparedBy" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "explanation" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RaFee_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RaFeeEvent" (
    "id" TEXT NOT NULL,
    "feeId" TEXT NOT NULL,
    "entryKey" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "amountMinor" INTEGER NOT NULL DEFAULT 0,
    "actorSub" TEXT NOT NULL,
    "reason" TEXT,
    "evidenceRef" TEXT,
    "ledgerKey" TEXT,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RaFeeEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RaStatement" (
    "id" TEXT NOT NULL,
    "partnerRef" TEXT NOT NULL,
    "partnerKind" TEXT NOT NULL,
    "currency" TEXT NOT NULL,
    "periodStart" TIMESTAMP(3) NOT NULL,
    "periodEnd" TIMESTAMP(3) NOT NULL,
    "fileHash" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "openingMinor" INTEGER NOT NULL,
    "closingMinor" INTEGER NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'SUBMITTED',
    "rejectedLines" INTEGER NOT NULL DEFAULT 0,
    "reconciliation" JSONB,
    "submittedBy" TEXT NOT NULL,
    "approvedBy" TEXT,
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RaStatement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RaStatementLine" (
    "id" TEXT NOT NULL,
    "statementId" TEXT NOT NULL,
    "lineNo" INTEGER NOT NULL,
    "caseId" TEXT NOT NULL,
    "serviceCompleted" BOOLEAN NOT NULL,
    "completedOn" TIMESTAMP(3),
    "invoiceRef" TEXT,
    "invoiceAmountMinor" INTEGER,
    "feeMinor" INTEGER NOT NULL DEFAULT 0,
    "refundMinor" INTEGER NOT NULL DEFAULT 0,
    "paidMinor" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "RaStatementLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RaAlert" (
    "id" TEXT NOT NULL,
    "ruleId" TEXT NOT NULL,
    "severity" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "caseId" TEXT,
    "partnerRef" TEXT,
    "fingerprint" TEXT NOT NULL,
    "evidence" JSONB NOT NULL,
    "currency" TEXT,
    "exposureMinor" INTEGER,
    "status" TEXT NOT NULL DEFAULT 'SUSPECTED',
    "investigationId" TEXT,
    "detectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMP(3),

    CONSTRAINT "RaAlert_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RaInvestigation" (
    "id" TEXT NOT NULL,
    "alertId" TEXT NOT NULL,
    "caseId" TEXT,
    "state" TEXT NOT NULL DEFAULT 'DETECTED',
    "assigneeSub" TEXT,
    "proposedOutcome" TEXT,
    "proposedCategory" TEXT,
    "recoveryMinor" INTEGER,
    "recoveryCostMinor" INTEGER,
    "proposedBy" TEXT,
    "approvedBy" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "openedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closedAt" TIMESTAMP(3),

    CONSTRAINT "RaInvestigation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RaTimeline" (
    "id" TEXT NOT NULL,
    "subjectKind" TEXT NOT NULL,
    "subjectId" TEXT NOT NULL,
    "fromState" TEXT,
    "toState" TEXT NOT NULL,
    "actorSub" TEXT NOT NULL,
    "note" TEXT NOT NULL,
    "evidenceRef" TEXT,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RaTimeline_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RaDispute" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "caseId" TEXT NOT NULL,
    "feeId" TEXT,
    "raisedByOrgRef" TEXT NOT NULL,
    "evidenceRef" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'OPEN',
    "ownerSub" TEXT,
    "reviewDueAt" TIMESTAMP(3) NOT NULL,
    "raisedBy" TEXT NOT NULL,
    "decidedBy" TEXT,
    "decidedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RaDispute_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RaRemedy" (
    "id" TEXT NOT NULL,
    "agreementKey" TEXT NOT NULL,
    "partnerRef" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "investigationId" TEXT NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'PROPOSED',
    "proposedBy" TEXT NOT NULL,
    "approvedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RaRemedy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RaCaseCost" (
    "id" TEXT NOT NULL,
    "orgRef" TEXT NOT NULL,
    "caseId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "amountMinor" INTEGER NOT NULL,
    "currency" TEXT NOT NULL,
    "basis" TEXT NOT NULL,
    "sourceRef" TEXT NOT NULL,
    "recordedBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RaCaseCost_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RaAction" (
    "id" TEXT NOT NULL,
    "orgRef" TEXT NOT NULL,
    "ruleId" TEXT NOT NULL,
    "issueKey" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "severity" TEXT NOT NULL,
    "evidence" JSONB NOT NULL,
    "recommendation" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DETECTED',
    "assigneeSub" TEXT,
    "approvedBy" TEXT,
    "measuredOutcome" TEXT,
    "verifiedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RaAction_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "RaCase_externalRef_key" ON "RaCase"("externalRef");

-- CreateIndex
CREATE INDEX "RaCase_agencyRef_idx" ON "RaCase"("agencyRef");

-- CreateIndex
CREATE INDEX "RaAttribution_source_idx" ON "RaAttribution"("source");

-- CreateIndex
CREATE INDEX "RaAttribution_originatingOrgRef_idx" ON "RaAttribution"("originatingOrgRef");

-- CreateIndex
CREATE UNIQUE INDEX "RaAttribution_caseId_version_key" ON "RaAttribution"("caseId", "version");

-- CreateIndex
CREATE INDEX "RaAttributionCorrection_caseId_state_idx" ON "RaAttributionCorrection"("caseId", "state");

-- CreateIndex
CREATE INDEX "RaAttributionPolicy_market_status_idx" ON "RaAttributionPolicy"("market", "status");

-- CreateIndex
CREATE INDEX "RaAgreement_payerPartyRef_status_idx" ON "RaAgreement"("payerPartyRef", "status");

-- CreateIndex
CREATE UNIQUE INDEX "RaAgreement_agreementKey_version_key" ON "RaAgreement"("agreementKey", "version");

-- CreateIndex
CREATE UNIQUE INDEX "RaContractSnapshot_caseId_quotationId_agreementKey_key" ON "RaContractSnapshot"("caseId", "quotationId", "agreementKey");

-- CreateIndex
CREATE UNIQUE INDEX "RaEvidence_supersedesId_key" ON "RaEvidence"("supersedesId");

-- CreateIndex
CREATE INDEX "RaEvidence_caseId_category_idx" ON "RaEvidence"("caseId", "category");

-- CreateIndex
CREATE INDEX "RaExistingPatientClaim_caseId_state_idx" ON "RaExistingPatientClaim"("caseId", "state");

-- CreateIndex
CREATE UNIQUE INDEX "RaFee_invoiceRef_key" ON "RaFee"("invoiceRef");

-- CreateIndex
CREATE INDEX "RaFee_payerPartyRef_state_idx" ON "RaFee"("payerPartyRef", "state");

-- CreateIndex
CREATE UNIQUE INDEX "RaFee_caseId_agreementKey_key" ON "RaFee"("caseId", "agreementKey");

-- CreateIndex
CREATE UNIQUE INDEX "RaFeeEvent_entryKey_key" ON "RaFeeEvent"("entryKey");

-- CreateIndex
CREATE INDEX "RaFeeEvent_feeId_idx" ON "RaFeeEvent"("feeId");

-- CreateIndex
CREATE UNIQUE INDEX "RaStatement_partnerRef_fileHash_key" ON "RaStatement"("partnerRef", "fileHash");

-- CreateIndex
CREATE UNIQUE INDEX "RaStatement_partnerRef_periodStart_version_key" ON "RaStatement"("partnerRef", "periodStart", "version");

-- CreateIndex
CREATE INDEX "RaStatementLine_caseId_idx" ON "RaStatementLine"("caseId");

-- CreateIndex
CREATE UNIQUE INDEX "RaStatementLine_statementId_lineNo_key" ON "RaStatementLine"("statementId", "lineNo");

-- CreateIndex
CREATE UNIQUE INDEX "RaAlert_fingerprint_key" ON "RaAlert"("fingerprint");

-- CreateIndex
CREATE INDEX "RaAlert_status_severity_idx" ON "RaAlert"("status", "severity");

-- CreateIndex
CREATE INDEX "RaAlert_caseId_idx" ON "RaAlert"("caseId");

-- CreateIndex
CREATE INDEX "RaAlert_partnerRef_idx" ON "RaAlert"("partnerRef");

-- CreateIndex
CREATE INDEX "RaInvestigation_state_idx" ON "RaInvestigation"("state");

-- CreateIndex
CREATE INDEX "RaInvestigation_alertId_idx" ON "RaInvestigation"("alertId");

-- CreateIndex
CREATE INDEX "RaTimeline_subjectKind_subjectId_idx" ON "RaTimeline"("subjectKind", "subjectId");

-- CreateIndex
CREATE INDEX "RaDispute_caseId_state_idx" ON "RaDispute"("caseId", "state");

-- CreateIndex
CREATE INDEX "RaDispute_raisedByOrgRef_idx" ON "RaDispute"("raisedByOrgRef");

-- CreateIndex
CREATE INDEX "RaRemedy_partnerRef_idx" ON "RaRemedy"("partnerRef");

-- CreateIndex
CREATE UNIQUE INDEX "RaCaseCost_orgRef_caseId_kind_sourceRef_key" ON "RaCaseCost"("orgRef", "caseId", "kind", "sourceRef");

-- CreateIndex
CREATE UNIQUE INDEX "RaAction_issueKey_key" ON "RaAction"("issueKey");

-- CreateIndex
CREATE INDEX "RaAction_orgRef_status_idx" ON "RaAction"("orgRef", "status");


-- Evidence, attribution, snapshots, fee history and investigation history are append-only: a correction is a new row.
CREATE OR REPLACE FUNCTION ra_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION '% is append-only', TG_TABLE_NAME; END $$;
CREATE TRIGGER "RaAttribution_append_only" BEFORE UPDATE OR DELETE ON "RaAttribution" FOR EACH ROW EXECUTE FUNCTION ra_append_only();
CREATE TRIGGER "RaEvidence_append_only" BEFORE UPDATE OR DELETE ON "RaEvidence" FOR EACH ROW EXECUTE FUNCTION ra_append_only();
CREATE TRIGGER "RaContractSnapshot_append_only" BEFORE UPDATE OR DELETE ON "RaContractSnapshot" FOR EACH ROW EXECUTE FUNCTION ra_append_only();
CREATE TRIGGER "RaFeeEvent_append_only" BEFORE UPDATE OR DELETE ON "RaFeeEvent" FOR EACH ROW EXECUTE FUNCTION ra_append_only();
CREATE TRIGGER "RaTimeline_append_only" BEFORE UPDATE OR DELETE ON "RaTimeline" FOR EACH ROW EXECUTE FUNCTION ra_append_only();
CREATE TRIGGER "RaStatementLine_append_only" BEFORE UPDATE OR DELETE ON "RaStatementLine" FOR EACH ROW EXECUTE FUNCTION ra_append_only();
CREATE TRIGGER "RaCase_no_delete" BEFORE DELETE ON "RaCase" FOR EACH ROW EXECUTE FUNCTION ra_append_only();
CREATE TRIGGER "RaFee_no_delete" BEFORE DELETE ON "RaFee" FOR EACH ROW EXECUTE FUNCTION ra_append_only();

-- An agreement that left DRAFT keeps its terms for ever; only its status and end date may still change.
CREATE OR REPLACE FUNCTION ra_agreement_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD."status" <> 'DRAFT' THEN RAISE EXCEPTION 'an approved agreement is never deleted'; END IF;
    RETURN OLD;
  END IF;
  IF OLD."status" <> 'DRAFT' AND (to_jsonb(NEW) - 'status' - 'effectiveTo') IS DISTINCT FROM (to_jsonb(OLD) - 'status' - 'effectiveTo') THEN
    RAISE EXCEPTION 'an approved agreement version is immutable';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "RaAgreement_immutable" BEFORE UPDATE OR DELETE ON "RaAgreement" FOR EACH ROW EXECUTE FUNCTION ra_agreement_immutable();
