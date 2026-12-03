-- Kiorly Pay WS2: standard checkout actions (mandate section 24), payment links through the product API, Passport-owned saved methods. Additive.
ALTER TABLE "PaymentIntent" ADD COLUMN "nextAction" JSONB;
ALTER TABLE "PayLinkIssue" ADD COLUMN "product" TEXT, ADD COLUMN "merchantId" TEXT, ADD COLUMN "method" TEXT, ADD COLUMN "subjectType" TEXT, ADD COLUMN "idempotencyKey" TEXT, ADD COLUMN "tokenEnc" TEXT;
CREATE UNIQUE INDEX "PayLinkIssue_idempotencyKey_key" ON "PayLinkIssue"("idempotencyKey");
ALTER TABLE "PaymentMethodToken" ADD COLUMN "dependantId" TEXT;
