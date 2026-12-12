-- Short demo inquiries are leads with intent DEMO; every existing row is a full join request (additive, default JOIN).
ALTER TABLE "Lead" ADD COLUMN "intent" TEXT NOT NULL DEFAULT 'JOIN';
CREATE INDEX "Lead_intent_idx" ON "Lead"("intent");
