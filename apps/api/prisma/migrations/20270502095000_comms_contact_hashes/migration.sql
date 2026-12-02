-- ADR-101 brief A step 4: keyed hashes of the contact points a communication used, so an opt-out reaches every product that messaged the address. Additive.
ALTER TABLE "Communication" ADD COLUMN "contactHashes" TEXT[] DEFAULT ARRAY[]::TEXT[];
CREATE INDEX "Communication_contactHashes_idx" ON "Communication" USING GIN ("contactHashes");
