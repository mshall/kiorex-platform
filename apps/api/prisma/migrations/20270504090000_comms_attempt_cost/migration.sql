-- ADR-101 hub extras: cost per message. Additive, nullable: units (SMS segments, 1 otherwise) and the cost from the channel document rate card; null = unknown.
ALTER TABLE "CommunicationAttempt" ADD COLUMN "units" INTEGER;
ALTER TABLE "CommunicationAttempt" ADD COLUMN "costMinor" INTEGER;
ALTER TABLE "CommunicationAttempt" ADD COLUMN "currency" TEXT;
