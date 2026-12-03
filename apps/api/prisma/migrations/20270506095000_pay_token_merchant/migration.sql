-- Kiorly Pay WS2: an organisation token is bound to the merchant it was enrolled with (WS5 joint-test finding, 4 Dec 2026). Additive.
ALTER TABLE "PaymentMethodToken" ADD COLUMN "merchantId" TEXT;
