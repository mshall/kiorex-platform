-- G-P1-07: when a link's status last changed by a Clinic identity event (merge, consent); orders late deliveries. Additive, nullable.
ALTER TABLE "KiorlyPatientLink" ADD COLUMN "statusChangedAt" TIMESTAMP(3);
