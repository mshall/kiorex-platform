-- identity-core: index exact-identifier resolution (qualification D-QUAL-12). Additive.
-- A coarse, locale-independent bucket: values with the same identifierKey() always share it (ASCII letters and non-zero digits, after NFKC and Arabic digits).
-- The index narrows the rows; the application still compares with identifierKey(), so matching rules are unchanged.
CREATE FUNCTION kx_identifier_bucket(text) RETURNS text
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE
AS $$ SELECT regexp_replace(upper(translate(normalize($1, NFKC), '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789')), '[^A-Z1-9]', '', 'g') $$;

CREATE INDEX "RegistryPractitioner_identifier_bucket_idx" ON "RegistryPractitioner" ("market", "licenceAuthority", kx_identifier_bucket("licenceNumber"));
CREATE INDEX "RegistryFacility_identifier_bucket_idx" ON "RegistryFacility" ("market", "licenceAuthority", kx_identifier_bucket("licenceNumber"));
CREATE INDEX "MasterOrganization_identifier_bucket_idx" ON "MasterOrganization" ("market", "registrationAuthority", kx_identifier_bucket("registrationNumber"));
CREATE INDEX "IdentityRegistration_lookup_idx" ON "IdentityRegistration" ("entityType", "market", "authority", "valueNorm");
