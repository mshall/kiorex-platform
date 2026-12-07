-- ADR-110 durable activation redemption ledger (Final Closure W2). Additive only.
CREATE TABLE "ActivationRedemption" (
    "id" TEXT NOT NULL,
    "jti" TEXT NOT NULL,
    "sub" TEXT NOT NULL,
    "orgRef" TEXT NOT NULL,
    "vertical" TEXT NOT NULL,
    "marketCode" TEXT NOT NULL,
    "next" TEXT NOT NULL,
    "attribution" TEXT,
    "status" TEXT NOT NULL DEFAULT 'REDEEMED',
    "redeemedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ActivationRedemption_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ActivationRedemption_jti_key" ON "ActivationRedemption"("jti");
CREATE INDEX "ActivationRedemption_sub_orgRef_idx" ON "ActivationRedemption"("sub", "orgRef");
CREATE INDEX "ActivationRedemption_orgRef_redeemedAt_idx" ON "ActivationRedemption"("orgRef", "redeemedAt");
CREATE INDEX "ActivationRedemption_status_redeemedAt_idx" ON "ActivationRedemption"("status", "redeemedAt");
