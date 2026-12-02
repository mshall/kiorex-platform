-- ADR-101 brief A step 6: the async CommunicationRequested path looks up contact points at the product with the hub's own key there. Additive, nullable.
ALTER TABLE "CommsProductConfig" ADD COLUMN "lookupBaseUrl" TEXT;
ALTER TABLE "CommsProductConfig" ADD COLUMN "hubKeyId" TEXT;
ALTER TABLE "CommsProductConfig" ADD COLUMN "hubKeySecretEnc" TEXT;
