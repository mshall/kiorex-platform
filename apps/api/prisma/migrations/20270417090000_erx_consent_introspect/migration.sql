-- eRx consent introspection: hashes of the consent token and patient reference of a relayed PrescriptionIssued (never the values), so the pharmacy can ask whether that consent still holds. Additive only: nullable columns and one index.
ALTER TABLE "RxRelayDelivery" ADD COLUMN     "consentTokenSha256" TEXT,
ADD COLUMN     "patientRefSha256" TEXT;

CREATE INDEX "RxRelayDelivery_clinicId_consentTokenSha256_idx" ON "RxRelayDelivery"("clinicId", "consentTokenSha256");
