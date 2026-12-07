-- Additive: opaque patientRef on ActivationRedemption + one REDEEMED row per (sub, orgRef).
ALTER TABLE "ActivationRedemption" ADD COLUMN IF NOT EXISTS "patientRef" TEXT;

CREATE INDEX IF NOT EXISTS "ActivationRedemption_patientRef_orgRef_idx"
  ON "ActivationRedemption"("patientRef", "orgRef");

-- Canonical identity: at most one active (REDEEMED) link per Passport subject + org.
-- REVOKED rows may coexist so a later re-link after explicit revoke remains possible.
CREATE UNIQUE INDEX IF NOT EXISTS "ActivationRedemption_sub_orgRef_redeemed_uidx"
  ON "ActivationRedemption"("sub", "orgRef")
  WHERE "status" = 'REDEEMED';
