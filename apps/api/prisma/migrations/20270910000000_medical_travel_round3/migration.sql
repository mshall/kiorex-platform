ALTER TABLE "TravelAgency" ADD COLUMN "entitlementRevokedAt" TIMESTAMP(3);

CREATE TABLE "TravelCoordination" (
    "id" TEXT NOT NULL,
    "agencyId" TEXT NOT NULL,
    "tripId" TEXT NOT NULL,
    "patientSub" TEXT NOT NULL,
    "product" TEXT NOT NULL,
    "providerOrgRef" TEXT NOT NULL,
    "service" TEXT NOT NULL,
    "preferredAt" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'AWAITING_PATIENT',
    "scheduledAt" TIMESTAMP(3),
    "consentedAt" TIMESTAMP(3),
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "TravelCoordination_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "TravelCoordination_tripId_idx" ON "TravelCoordination"("tripId");
CREATE INDEX "TravelCoordination_providerOrgRef_status_idx" ON "TravelCoordination"("providerOrgRef", "status");
CREATE INDEX "TravelCoordination_patientSub_idx" ON "TravelCoordination"("patientSub");
