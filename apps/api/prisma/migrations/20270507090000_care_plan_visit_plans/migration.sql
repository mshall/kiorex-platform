-- Visit plans (additive): the plan a patient chose (one visit, 1-3 weeks, monthly subscription, sessions) and where (home or clinic).
ALTER TABLE "CarePlanBooking" ADD COLUMN "planKind" TEXT;
ALTER TABLE "CarePlanBooking" ADD COLUMN "planJson" JSONB;
ALTER TABLE "CarePlanBooking" ADD COLUMN "serviceLocation" TEXT;
