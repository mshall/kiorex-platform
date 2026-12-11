-- identity-core round 2: organization legal profile fields (additive)
ALTER TABLE "MasterOrganization" ADD COLUMN "addresses" JSONB NOT NULL DEFAULT '[]';
ALTER TABLE "MasterOrganization" ADD COLUMN "contacts" JSONB NOT NULL DEFAULT '[]';
ALTER TABLE "MasterOrganization" ADD COLUMN "effectiveFrom" TIMESTAMP(3);
