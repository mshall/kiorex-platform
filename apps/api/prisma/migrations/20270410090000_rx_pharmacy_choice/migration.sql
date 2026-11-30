-- eRx P2-5: the patient chooses the pharmacy for an issued prescription (and may change it while nothing was dispensed). Additive columns on RxPharmacyBinding.
ALTER TABLE "RxPharmacyBinding" ADD COLUMN "pharmacyId" TEXT;
ALTER TABLE "RxPharmacyBinding" ADD COLUMN "sub" TEXT;
ALTER TABLE "RxPharmacyBinding" ADD COLUMN "status" TEXT NOT NULL DEFAULT 'ACTIVE';
ALTER TABLE "RxPharmacyBinding" ADD COLUMN "withdrawnAt" TIMESTAMP(3);
