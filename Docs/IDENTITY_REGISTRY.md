# Identity registry (Universal Identity Framework, waves 1 and 6)

Canonical records: practitioner and facility (`provider-registry`), organization, branch, worker, identifiers and product-local mappings (`organization-registry`).
Patient identity stays with EMPI. Relationships, memberships, credentials and privileges are separate: an index entry grants nothing.

## Roles
`super_admin`, or a domain steward: `identity_provider_steward` (practitioners), `identity_org_steward` (organizations, facilities, branches), `identity_workforce_steward`.
`ops_admin` and partner roles have no access. The steward roles are deny-by-default internal roles (`auth/internal-roles.ts`); Passport must also be able to issue them (`kx_roles`) before anyone other than a super admin can sign in with one.

Console: `/identity-governance` in `apps/ops` (Arabic and English): queues, duplicates, records, migration.

## Rules
- Verification, proposal approval and migration approval need a second person and a fresh MFA step-up.
- Setting a facility's operating organization, including the first time, is a proposal that a second person approves.
- Organization addresses and contacts accept listed business fields only, and change by proposal.
- Queues show ids and states; account claims, credentials and relationships are decided on the relationship registry's own routes.
- An identity dispute (`/identity/disputes`) blocks merge and unmerge of the record until a second person closes it.
- Departments and cost centres are structure only and stay within one legal organization.
- Duplicate candidates come from identical identifiers (strong) or names (weak). Nothing merges automatically.
- A merge keeps the source as a `MERGED` tombstone, re-points mappings (original id kept) and moves organization/facility links. Affiliations and privileges do not move.
- Unmerge restores what that merge moved and lists mappings added to the survivor since.
- Migration: discovery and dry run write only the run report. Apply creates mappings for exact identifier matches only, and can be rolled back.

## Launch locks (default OFF)
- `KX_IDENTITY_MERGE_ENABLED=true` allows executing merges.
- `KX_IDENTITY_MIGRATION_APPLY_ENABLED=true` allows applying a migration run.
Neither is set on any deployment. Turning them on is a founder decision.

Exact-identifier resolution reads through an expression index (`kx_identifier_bucket`, migration `identity_identifier_index`); `identifierKey()` still decides equality.

Matching evaluation, migration reports and the regional position: `IDENTITY_MATCHING_EVALUATION.md`.

API: `/api/v1/identity/*` (see `API.md`).
