# Reference catalogues (national medicine list and lab tests): master in the platform (ADR-063)

Decision and deviations from the research brief: `_docs/adr/ADR-063-national-reference-catalogues.md` (workspace). Research, licence verdicts, draft letters: `_docs/briefs/REFERENCE_CATALOGUES_MOH_RESEARCH_2026-11-28.md`. Contract: `@kiorex/contracts` 1.14.0, `openapi/kiorex-reference-catalogue.v1.openapi.json`.

**There is no catalogue content in this repository.** Both catalogues start empty. Data enters only through an uploaded file that a second super admin approves. The files under `apps/api/test/fixtures/reference/` are synthetic, labelled TEST, used by tests only, and refused by the API outside a test run.

## Console: Kiorly admin and Kiorex ops, "Reference catalogues" (`/reference-catalogues`)
- Two cards (EDA medicines, LOINC tests) with source badge, licence chip, as-of date, release (LOINC), snapshot number, item count, approvals waiting.
- **Items**: search (Arabic normalisation, pg_trgm), filters (form or specimen system, product type or class, registration or LOINC status, withdrawn, Arabic name, GTIN), keyset pagination, detail with the version history and the licence evidence of each version, CSV export (licence gated, audited, five per hour per person, `#` header lines carry the attribution, the as-of date, the source and, for LOINC, the required notice).
- **Imports**: New import (source, as-of, licence, licence evidence, LOINC release, full or delta file), upload CSV or XLSX, validation report (errors and warnings per row, detected column mapping, unused columns), comparison with the current list (added, changed, unchanged, withdrawn, reinstated, samples, full CSV), Send for approval (warnings must be acknowledged), then the second super admin sees "waiting for your approval" and Approves or Rejects (reason). **Restore snapshot N** creates a rollback import that goes through the same approval.

## Roles
| Action | Roles |
|---|---|
| read list, items, imports, issues, diff | `ops_admin`, `super_admin`, `kiorly_ops`, `kiorly_admin` |
| create import, upload, rediff, submit, cancel, restore request | `super_admin`, `kiorly_admin` (the maker; only the maker uploads, submits or cancels) |
| approve, reject, export switch | `super_admin`, never the maker (API 403 `TWO_PERSON_RULE`, database CHECK) |
| export CSV | ops roles; `kiorly_admin` for the Kiorly roles; refused while the licence record does not allow it |

`apps/api/src/auth/kiorly-roles.ts` lists the Kiorly allowances; `test/kiorly-roles.int.spec.ts` proves every other route stays closed.

## API (all under `/api/v1`)
`GET/PATCH admin/reference-catalogues`, `GET .../:kind/items|facets|items/:itemKey|imports|export.csv`, `POST .../:kind/imports|restore`, `GET .../imports/:id|issues|diff.csv`, `PUT .../imports/:id/file?name=` (`application/octet-stream`, at most 50 MB), `POST .../imports/:id/rediff|submit|cancel|approve|reject`. Feed (products): `GET reference/v1/catalogues`, `GET reference/v1/:kind/snapshot?since&after&limit`.

## Import file format
- CSV (comma, semicolon or tab, UTF-8, BOM allowed) or XLSX (first sheet, text cells; dates as text `YYYY-MM-DD` or Excel date serials).
- Headers are matched by alias, case and punctuation ignored. **Medicines**: `Reg No` (required), `Trade Name` (required), `Trade Name (Arabic)`, `Generic Name`, `Strength`, `Strength Unit`, `Dosage Form`, `Route`, `Pack unit and details`, `Pack Size`, `Applicant`, `Company name`, `Product type`, `License status`, `Registration Date`, `Reg Expiry date`, `Storage condition`, `Price status` (text, not a price), `GTIN`, `ATC`, `Public Price` + `Public Price As Of` + `Public Price Source` (a price needs both, otherwise error). **LOINC**: the LOINC table column names (`LOINC_NUM`, `LONG_COMMON_NAME` required; `COMPONENT`, `PROPERTY`, `TIME_ASPCT`, `SYSTEM`, `SCALE_TYP`, `METHOD_TYP`, `CLASS`, `SHORTNAME`, `EXAMPLE_UCUM_UNITS`, `STATUS`, `EXTERNAL_COPYRIGHT_NOTICE`, `VersionFirstReleased`, `VersionLastChanged`) plus `ARABIC_NAME`, `ARABIC_COMPONENT`, `ARABIC_SYSTEM`, `ARABIC_SOURCE`.
- Checks: required fields, duplicate key in the file, GTIN check digit, LOINC check digit, dates, bad encoding, price with source and date, large removal.
- Fields the source does not state stay empty. Nothing is defaulted, inferred or invented (no Rx or OTC, no schedule, no price, no ATC).

## LOINC helper
`node apps/api/scripts/loinc-import-helper.mjs --loinc Loinc.csv --out loinc-import.csv [--arabic arJO32LinguisticVariant.csv] [--classes CHEM,HEM/BC,... | ALL] [--drop-third-party] [--active-only]`. Reads your local files only (streaming), keeps the lab classes you choose, drops codes with a bad check digit (and says how many), merges the optional linguistic layer as a draft Arabic layer tagged `ARABIC_SOURCE`, keeps `EXTERNAL_COPYRIGHT_NOTICE` with the row. Never commit the downloaded or the generated file. Test: `src/reference-catalogue/loinc-helper.unit.spec.ts` with synthetic files only.

## Data model (migration `20270320090000_reference_catalogues`, additive)
`ReferenceCatalogue` (one row per kind, licence, attribution, export switch, current snapshot), `ReferenceImport` (provenance, status, two-person CHECK, trigger: never deleted once submitted, provenance never changes), `ReferenceImportRow` and `ReferenceImportIssue` (staging while the import is open), `ReferenceItem` (one row per item version, trigger: append-only, only closing a version may change; one current version per item; partial indexes and a trigram GIN index on current rows).

## Feed
Two ways in (`ReferenceFeedGuard`), both HMAC over the canonical request with the secret never sent, and the page is signed with the same secret: (1) the control-plane product key (`X-Kiorex-Product-Key`), per product; (2) the DEDICATED feed client of the environment (`KIORLY_REFERENCE_FEED_CLIENTS`, `X-Kiorly-Client-Key` scheme; platform `KIORLY_REFERENCE_FEED_CLIENTS` (JSON array of `{product, keyId, secret}`; `product` is `kiorly-pharmacy` or `kiorly-lab`; key id at least 8 and secret at least 32 characters; at most two active entries per product for rotation) and, in each product, `KIOREX_REFERENCE_FEED_CLIENT_KEY` + `KIOREX_REFERENCE_FEED_CLIENT_SECRET`. NOT the plan-price pair and no fallback to it. `DRUG_EG` is served only to `kiorly-pharmacy` and `LAB_LOINC` only to `kiorly-lab`; the other kind answers 403 `FEED_NOT_FOR_PRODUCT`; each pull is logged with product and key id. Read-only reference data, no tenant data. Pages carry the current version of every item changed after `since` (withdrawn items as status WITHDRAWN), the catalogue's licence and attribution, and `nextAfter` for keyset paging. An empty catalogue answers a signed empty page at snapshot 0. `REFERENCE_FEED_DISABLED=true` answers 404. Generate a pair per environment with `scripts/gen-reference-feed-credentials.mjs <env>` (workspace root).

## Tests
Unit: `src/reference-catalogue/*.unit.spec.ts` (reader, mapping, XLSX, LOINC helper). Integration (private database): `test/reference-catalogue.int.spec.ts` (roles, validation, maker-checker, database rules, search and paging, diff, stale base, rollback, LOINC export and notice, feed signatures and scoping), `test/kiorly-roles.int.spec.ts`. Console: `apps/ops/src/__tests__/reference-catalogues.test.tsx`.
