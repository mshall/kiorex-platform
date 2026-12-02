-- ADR-101: product callback and hub-key secrets by REFERENCE (aws-sm:, huawei-csms:, env:), set by ops. Additive, nullable; the encrypted dev values stay as a fallback for local development.
ALTER TABLE "CommsProductConfig" ADD COLUMN "callbackSecretRef" TEXT;
ALTER TABLE "CommsProductConfig" ADD COLUMN "hubKeySecretRef" TEXT;
