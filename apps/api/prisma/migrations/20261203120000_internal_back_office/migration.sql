-- Internal back office: staff directory and access reviews (additive).
CREATE TABLE "InternalStaffMember" (
  "id" TEXT NOT NULL,
  "brand" TEXT NOT NULL,
  "department" TEXT NOT NULL,
  "displayName" TEXT NOT NULL,
  "workEmail" TEXT NOT NULL,
  "passportSub" TEXT,
  "roles" TEXT[],
  "status" TEXT NOT NULL DEFAULT 'ACTIVE',
  "onboardedBy" TEXT NOT NULL,
  "onboardedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "offboardedBy" TEXT,
  "offboardedAt" TIMESTAMP(3),
  "offboardReason" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "InternalStaffMember_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "InternalStaffMember_brand_workEmail_key" ON "InternalStaffMember"("brand", "workEmail");
CREATE INDEX "InternalStaffMember_brand_status_idx" ON "InternalStaffMember"("brand", "status");

CREATE TABLE "InternalAccessReview" (
  "id" TEXT NOT NULL,
  "brand" TEXT NOT NULL,
  "reviewer" TEXT NOT NULL,
  "decision" TEXT NOT NULL,
  "note" TEXT,
  "snapshot" JSONB NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "InternalAccessReview_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "InternalAccessReview_brand_createdAt_idx" ON "InternalAccessReview"("brand", "createdAt");
