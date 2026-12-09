-- Delegation: a guardian may redeem for a Dependant. One active link per (subject, org, person), where "person" is the subject (NULL) or one dependant.
ALTER TABLE "ActivationRedemption" ADD COLUMN IF NOT EXISTS "dependantId" TEXT;

DROP INDEX IF EXISTS "ActivationRedemption_sub_orgRef_redeemed_uidx";
CREATE UNIQUE INDEX IF NOT EXISTS "ActivationRedemption_sub_orgRef_person_redeemed_uidx"
  ON "ActivationRedemption"("sub", "orgRef", COALESCE("dependantId", ''))
  WHERE "status" = 'REDEEMED';
