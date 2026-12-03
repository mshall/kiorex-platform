-- Kiorly Pay WS2 (mandate sections 9, 14, 15, 21, 22, 33): canonical orchestration records. Additive only: new nullable columns, new tables, no existing value changed.
ALTER TABLE "PaymentIntent" ADD COLUMN "providerAccountId" TEXT, ADD COLUMN "merchantId" TEXT, ADD COLUMN "operatingModel" TEXT, ADD COLUMN "product" TEXT, ADD COLUMN "productRef" TEXT,
  ADD COLUMN "configVersion" INTEGER, ADD COLUMN "captureMode" TEXT, ADD COLUMN "method" TEXT, ADD COLUMN "idempotencyKey" TEXT, ADD COLUMN "requestHash" TEXT;
CREATE UNIQUE INDEX "PaymentIntent_idempotencyKey_key" ON "PaymentIntent"("idempotencyKey");

ALTER TABLE "Payout" ADD COLUMN "approvedBy" TEXT, ADD COLUMN "approvedAt" TIMESTAMP(3), ADD COLUMN "submittedAt" TIMESTAMP(3), ADD COLUMN "confirmedAt" TIMESTAMP(3), ADD COLUMN "reconciledAt" TIMESTAMP(3),
  ADD COLUMN "failedAt" TIMESTAMP(3), ADD COLUMN "failureCode" TEXT, ADD COLUMN "rail" TEXT, ADD COLUMN "railBatchRef" TEXT, ADD COLUMN "railRef" TEXT, ADD COLUMN "beneficiaryRef" TEXT, ADD COLUMN "providerAccountId" TEXT;

ALTER TABLE "PaymentDispute" ADD COLUMN "source" TEXT, ADD COLUMN "evidenceSubmittedAt" TIMESTAMP(3), ADD COLUMN "liability" TEXT, ADD COLUMN "providerAccountId" TEXT;

ALTER TABLE "CommissionSavedMethod" ADD COLUMN "methodTokenId" TEXT;

CREATE TABLE "PaymentAttempt" (
    "id" TEXT NOT NULL, "paymentId" TEXT NOT NULL, "seq" INTEGER NOT NULL, "operation" TEXT NOT NULL, "providerId" TEXT NOT NULL, "providerAccountId" TEXT NOT NULL,
    "adapterVersion" TEXT NOT NULL, "merchantId" TEXT, "configVersion" INTEGER NOT NULL, "routingDecisionId" TEXT, "environment" TEXT NOT NULL, "amountMinor" INTEGER NOT NULL,
    "currency" TEXT NOT NULL, "idempotencyKey" TEXT NOT NULL, "state" TEXT NOT NULL DEFAULT 'STARTED', "failureClass" TEXT, "failureCode" TEXT, "providerRef" TEXT,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "finishedAt" TIMESTAMP(3), "resolvedBy" TEXT,
    CONSTRAINT "PaymentAttempt_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PaymentAttempt_idempotencyKey_key" ON "PaymentAttempt"("idempotencyKey");
CREATE UNIQUE INDEX "PaymentAttempt_paymentId_seq_key" ON "PaymentAttempt"("paymentId", "seq");
CREATE INDEX "PaymentAttempt_state_startedAt_idx" ON "PaymentAttempt"("state", "startedAt");
CREATE INDEX "PaymentAttempt_providerAccountId_startedAt_idx" ON "PaymentAttempt"("providerAccountId", "startedAt");
ALTER TABLE "PaymentAttempt" ADD CONSTRAINT "PaymentAttempt_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "PaymentIntent"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
-- History is never reassigned: the identity of an attempt (who was called, under which configuration and decision) cannot change after it is written.
CREATE OR REPLACE FUNCTION pay_attempt_identity_fixed() RETURNS trigger AS $$
BEGIN
  IF NEW."paymentId" <> OLD."paymentId" OR NEW."seq" <> OLD."seq" OR NEW."operation" <> OLD."operation" OR NEW."providerId" <> OLD."providerId" OR NEW."providerAccountId" <> OLD."providerAccountId"
     OR NEW."adapterVersion" <> OLD."adapterVersion" OR NEW."configVersion" <> OLD."configVersion" OR NEW."routingDecisionId" IS DISTINCT FROM OLD."routingDecisionId" OR NEW."merchantId" IS DISTINCT FROM OLD."merchantId"
     OR NEW."environment" <> OLD."environment" OR NEW."amountMinor" <> OLD."amountMinor" OR NEW."currency" <> OLD."currency" OR NEW."idempotencyKey" <> OLD."idempotencyKey" THEN
    RAISE EXCEPTION 'PAYMENT_ATTEMPT_HISTORY_FIXED: the provider, account, configuration and decision of attempt % cannot be changed', OLD."id";
  END IF;
  IF TG_OP = 'UPDATE' AND OLD."state" IN ('SUCCEEDED', 'FAILED', 'CANCELED') AND NEW."state" <> OLD."state" THEN
    RAISE EXCEPTION 'PAYMENT_ATTEMPT_FINAL: attempt % is already %', OLD."id", OLD."state";
  END IF;
  RETURN NEW;
END
$$ LANGUAGE plpgsql;
CREATE TRIGGER payment_attempt_identity_fixed BEFORE UPDATE ON "PaymentAttempt" FOR EACH ROW EXECUTE FUNCTION pay_attempt_identity_fixed();
CREATE OR REPLACE FUNCTION pay_attempt_no_delete() RETURNS trigger AS $$ BEGIN RAISE EXCEPTION 'PAYMENT_ATTEMPT_HISTORY_FIXED: attempts are never deleted'; END $$ LANGUAGE plpgsql;
CREATE TRIGGER payment_attempt_no_delete BEFORE DELETE ON "PaymentAttempt" FOR EACH ROW EXECUTE FUNCTION pay_attempt_no_delete();

CREATE TABLE "PayRoutingDecision" (
    "id" TEXT NOT NULL, "paymentId" TEXT, "mode" TEXT NOT NULL, "configVersion" INTEGER NOT NULL, "policyLabel" TEXT NOT NULL, "ruleId" TEXT, "strategy" TEXT NOT NULL,
    "canary" BOOLEAN NOT NULL DEFAULT false, "override" BOOLEAN NOT NULL DEFAULT false, "chosen" TEXT, "ordered" JSONB NOT NULL, "candidates" JSONB NOT NULL, "shadow" JSONB,
    "context" JSONB NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PayRoutingDecision_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "PayRoutingDecision_paymentId_idx" ON "PayRoutingDecision"("paymentId");
CREATE INDEX "PayRoutingDecision_createdAt_idx" ON "PayRoutingDecision"("createdAt");

CREATE TABLE "PayKillSwitch" (
    "id" TEXT NOT NULL, "target" TEXT NOT NULL, "reason" TEXT NOT NULL, "activatedBy" TEXT NOT NULL, "activatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "liftRequestedBy" TEXT, "liftRequestedAt" TIMESTAMP(3), "liftedBy" TEXT, "liftedAt" TIMESTAMP(3),
    CONSTRAINT "PayKillSwitch_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "PayKillSwitch_two_person_lift" CHECK ("liftedBy" IS NULL OR ("liftRequestedBy" IS NOT NULL AND "liftedBy" <> "liftRequestedBy"))
);
CREATE INDEX "PayKillSwitch_target_liftedAt_idx" ON "PayKillSwitch"("target", "liftedAt");

CREATE TABLE "PaymentMethodToken" (
    "id" TEXT NOT NULL, "ownerKind" TEXT NOT NULL, "ownerRef" TEXT NOT NULL, "providerAccountId" TEXT NOT NULL, "providerTokenRef" TEXT NOT NULL, "methodFamily" TEXT NOT NULL DEFAULT 'card',
    "brand" TEXT, "last4" TEXT, "expMonth" INTEGER, "expYear" INTEGER, "mitAllowed" BOOLEAN NOT NULL DEFAULT false, "consentRef" TEXT, "consentAt" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'ACTIVE', "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "revokedAt" TIMESTAMP(3), "revokedBy" TEXT,
    CONSTRAINT "PaymentMethodToken_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "PaymentMethodToken_last4" CHECK ("last4" IS NULL OR "last4" ~ '^[0-9]{4}$'),
    CONSTRAINT "PaymentMethodToken_mit_needs_consent" CHECK (NOT "mitAllowed" OR "consentAt" IS NOT NULL)
);
CREATE UNIQUE INDEX "PaymentMethodToken_providerAccountId_providerTokenRef_key" ON "PaymentMethodToken"("providerAccountId", "providerTokenRef");
CREATE INDEX "PaymentMethodToken_ownerKind_ownerRef_status_idx" ON "PaymentMethodToken"("ownerKind", "ownerRef", "status");
