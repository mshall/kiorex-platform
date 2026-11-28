-- Secure delivery of the one-time enrolment code of an approved CONNECTED onboarding draft (additive: one new table, nothing existing changes).
CREATE TABLE "LeadEnrolmentReveal" (
    "id" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "enrolmentId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "codeEnc" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "linkChannel" TEXT,
    "linkSentAt" TIMESTAMP(3),
    "otpHash" TEXT,
    "otpExpiresAt" TIMESTAMP(3),
    "otpSentAt" TIMESTAMP(3),
    "otpSends" INTEGER NOT NULL DEFAULT 0,
    "otpFails" INTEGER NOT NULL DEFAULT 0,
    "failsTotal" INTEGER NOT NULL DEFAULT 0,
    "revealedAt" TIMESTAMP(3),
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LeadEnrolmentReveal_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "LeadEnrolmentReveal_status_check" CHECK ("status" IN ('ACTIVE','REVEALED','EXPIRED','REVOKED','LOCKED')),
    CONSTRAINT "LeadEnrolmentReveal_burned_check" CHECK ("status" = 'ACTIVE' OR "codeEnc" IS NULL)
);

CREATE UNIQUE INDEX "LeadEnrolmentReveal_tokenHash_key" ON "LeadEnrolmentReveal"("tokenHash");
CREATE INDEX "LeadEnrolmentReveal_requestId_status_idx" ON "LeadEnrolmentReveal"("requestId", "status");
CREATE INDEX "LeadEnrolmentReveal_expiresAt_idx" ON "LeadEnrolmentReveal"("expiresAt");

ALTER TABLE "LeadEnrolmentReveal" ADD CONSTRAINT "LeadEnrolmentReveal_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "LeadOnboardingRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;
