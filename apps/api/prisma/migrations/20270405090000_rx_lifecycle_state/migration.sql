-- eRx P2-4: the issuing Clinic cancelled or superseded this prescription (contracts 1.16.0). Additive, nullable.
ALTER TABLE "SharedRecord" ADD COLUMN "rxState" TEXT;
ALTER TABLE "SharedRecord" ADD COLUMN "rxStateAt" TIMESTAMP(3);
