# Kiorex Digital Health Passport

A patient (or a guardian, for a dependant) shows a **dynamic QR code**. A Kiorly provider (Clinic, Pharmacy, Lab) scans it and, **only with the patient's approval**, receives minimal identity details to register or find the person. The QR carries nothing but a short-lived signed token; no medical history is ever part of the passport.

Built on `@kiorex/patient-identity` 0.1.0 (vendored: `vendor/kiorex-patient-identity-0.1.0.tgz`, the same way as `@kiorex/contracts` and `@kiorex/erx-core`). The token format is `kxhp1`, the relationship rules are `canActFor`, the event is `HealthPassportRedeemed` (built with the package builder and `assertNoPii`).

Flag: `kiorex.health_passport` (module, ON by default per ADR-023, GLOBAL or MARKET scope). OFF means every route below answers `403 FEATURE_DISABLED { key, scope }`, including the patient's own revoke routes (stored shares and history stay in the database). Code: `apps/api/src/passport/`.

## Flows

**1. Show the code.** Patient app or web calls `POST /me/passport/tokens`. The API signs a `kxhp1` token (HMAC-SHA256, key id inside the token, ttl 120 s) and stores its `jti` (never the token). The client renders the token as a QR and replaces it about 15 s before it expires. A guardian chooses a dependant; this works only while the `Dependant` row is live and unexpired (`guardianMayShare` = `canActFor(GIVE_CONSENT)` over the dependant row; the adult cut-off is `Dependant.expiresAt`).

**2. First scan (no grant): patient approval.** The provider calls `POST /partner/passport/redeem`. The token is consumed (single use), and because the provider organisation has no active grant the API answers `202 { status: "PENDING_PATIENT_APPROVAL", approvalId, expiresAt, pollAfterSeconds }`. The patient sees the request under "Waiting for your decision" (`GET /me/passport/pending-approvals`), can approve all or a subset of the requested fields, or decline (`POST /me/passport/approvals/:id`). Approval creates a `PassportShareGrant` (one live grant per person and provider; default lifetime 365 days). The provider polls `GET /partner/passport/approvals/:id`: `202` while waiting, then `200 GRANTED` with the data **once**, or `DENIED`, `EXPIRED` (10 min), `REVOKED`, `ALREADY_DELIVERED`.

**3. Later scans (active grant).** `redeem` answers `200` directly with the granted fields. `CHECK_IN` tokens require an existing grant (otherwise `403 PASSPORT_GRANT_REQUIRED`, token not consumed); `IDENTITY_SHARE` tokens go through flow 2 when there is no grant.

**4. Revoke.** `POST /me/passport/shares/:id/revoke` ends a grant: the next scan by that provider is pending approval again. `POST /me/passport/tokens/:jti/revoke` kills one unused token. `POST /me/passport/tokens/revoke-all` (lost device) kills every unused token and declines pending requests.

**Lost device.** A token is bound to the patient session that issued it (`sessionSid`). Signing out everywhere or an OIDC back-channel logout marks that session revoked, and redeem refuses its tokens (`403 PASSPORT_TOKEN_REVOKED`); no extra call is needed. `revoke-all` is the explicit button. Unused tokens expire after 120 s anyway; a grant (the standing permission) is only ended by the patient revoking it.

## Patient endpoints (patient auth, `/api/v1/me/passport`)

| Method and path | What |
|---|---|
| `POST /tokens` `{ purpose: IDENTITY_SHARE or CHECK_IN, dependantId?, providerScope? }` | Issues a token: `{ token, jti, expiresAt, ttlSeconds }`. `providerScope` is `ANY_ON_SCAN` (default) or one provider organisation id. 403 `NOT_GUARDIAN`, `GUARDIAN_ACCESS_EXPIRED`. |
| `POST /tokens/:jti/revoke` | Revokes one unused token (404 when none). |
| `POST /tokens/revoke-all` | Lost device. `{ revokedTokens, deniedApprovals }`. |
| `GET /shares` | `{ grants[], events[] }`: who may read which fields, and the history. Ids and codes only, never a demographic value. |
| `POST /shares/:id/revoke` | Ends a grant (idempotent). |
| `GET /pending-approvals` | Requests waiting for a decision. |
| `POST /approvals/:id` `{ decision: approve or deny, fields?, expiresInDays? }` | Decides. 410 when expired, 409 when already decided. |

## Provider endpoints (signed Kiorly partner request)

Both routes use the same credentials and signature as `GET /partner/commissions/settlement-statement`: headers `X-Kiorly-Client-Key`, `-Timestamp` (within 5 min), `-Nonce` (one time), `-Signature` (Kiorly request HMAC over method, path and body hash; use `signKiorlyRequest` from `@kiorex/contracts`).

- **Kiorly Clinic**: the Clinic client key, signed with the Clinic's per-organisation secret (or the shared Clinic webhook secret while `COMMISSION_STATEMENT_CLINIC_AUTH` allows it), and `X-Kiorly-Org-Ref: <tenantId>` (required). The tenant is the provider organisation.
- **Kiorly Pharmacy, Lab and Radiology**: their registered partner client key and webhook secret (`PartnerRegistration` kind `PHARMACY`, `LAB` or `RADIOLOGY`; ops registers a radiology centre with `POST /admin/partners/radiology`). The provider organisation is the registration id (the header is optional and must match). Radiology has no environment default credentials: a registration is mandatory in every environment.
- The provider organisation is always the authenticated one. `providerProduct` in the body must equal the authenticated product (`CLINIC`, `PHARMACY`, `LAB`, `RADIOLOGY`), else `403 PARTNER_PRODUCT_MISMATCH`.

`POST /api/v1/partner/passport/redeem` body `{ token, providerProduct, requestedFields?, purpose?, providerName? }`:

- `requestedFields`: any of `name`, `dob`, `sex`, `phone`, `nationalIdLast4`, `nationalIdFull`. Default `name, dob, sex, phone`. `nationalIdFull` is dropped (listed in `withheldFields`) unless the deployment sets `HEALTH_PASSPORT_ALLOW_FULL_NID=true`, and is released only if the patient also granted it.
- `purpose`: optional; the token must have been issued for it (`403 PASSPORT_WRONG_PURPOSE`).
- `providerName`: display name shown to the patient ("Alpha Clinic"); never used for access.

Success `200`:

```json
{ "status": "GRANTED", "kiorexPatientRef": "kxpr_...", "subjectKind": "SELF", "purpose": "IDENTITY_SHARE",
  "grantedFields": ["name","dob"], "notGrantedFields": [],
  "fields": { "name": { "ar": "...", "en": "..." }, "dob": "1990-05-17", "sex": "FEMALE", "phone": "+201000000001", "nationalIdLast4": "1234" } }
```

Only granted fields appear; a field the person does not have is absent (nothing is guessed). `kiorexPatientRef` is `HMAC(person, provider organisation and product)`: stable for one provider, different for every other provider, so two providers cannot correlate the same person. For a dependant `subjectKind` is `DEPENDANT`, `contactIsGuardian` is `true` and the phone is the guardian's (a dependant has no phone or national id of their own).

Refusals: `401 PASSPORT_TOKEN_INVALID` (malformed, bad signature, unknown key), `410 PASSPORT_TOKEN_EXPIRED`, `409 PASSPORT_TOKEN_REPLAYED`, `403 PASSPORT_TOKEN_REVOKED`, `403 PASSPORT_WRONG_SCOPE`, `403 PASSPORT_WRONG_PURPOSE`, `403 PASSPORT_SUBJECT_UNAVAILABLE` (dependant removed or adult), `403 PASSPORT_GRANT_REQUIRED` (CHECK_IN without grant), `429 PARTNER_RATE_LIMITED` (with `Retry-After`). Single use is one conditional `UPDATE ... WHERE redeemedAt IS NULL`, so two concurrent scans have exactly one winner.

`GET /api/v1/partner/passport/approvals/:id`: as in flow 2. Another organisation's id is `404`.

## Privacy rules built in

- The QR payload is `kxhp1.<payload>.<sig>`: version, key id, opaque token-row reference, `jti`, scope, purpose, `iat`, `exp`. No name, phone, date of birth or national id.
- Database tables hold ids, closed codes and field **names** only (`PassportTokenIssue`, `PassportShareGrant`, `PassportApproval`, `PassportShareEvent`). Values are read from the profile at redeem time, so an edit is never stale and a revoke is immediate.
- The national id is never released in full by default; only the last 4 digits can be granted.
- Medical history, records, prescriptions and results are never returned.
- Audit log rows (`passport.redeemed`, `passport.redeem_refused`) carry codes and field names only. `HealthPassportRedeemed` goes to the internal outbox (`subjectRef` is the per-provider `kiorexPatientRef`, plus `jti`, `purpose`, `providerTenantId`; `assertNoPii` passes).
- A refused scan by the wrong provider, a replay or a revoked token is also written to the patient's history (`REDEEM_REFUSED`, code only).

## Environment variables

| Variable | Default | Meaning |
|---|---|---|
| `HEALTH_PASSPORT_KEYS` | dev key outside production; in production **absent = the platform still boots**, one warning is logged (no values) and every passport route (patient and partner) answers `503 HEALTH_PASSPORT_KEYS_NOT_CONFIGURED` until it is set. A malformed value still fails the boot. | JSON array `[{"kid":"k2","secret":"<16+ chars>"},{"kid":"k1","secret":"..."}]`. The first key signs; all keys verify. Rotate by prepending a new key, and drop the old one after 10 minutes (tokens live 120 s). Secrets by reference in the secret store, never committed. |
| `HEALTH_PASSPORT_ALLOW_FULL_NID` | `false` | Allow `nationalIdFull` to be requested and granted. Needs a market policy decision first (counsel: PDPL). |
| `HEALTH_PASSPORT_GRANT_DAYS` | `365` | Lifetime of a grant created by an approval (0 = no expiry). |
| `HEALTH_PASSPORT_APPROVAL_TTL_SECONDS` | `600` | How long a provider's pending request waits for the patient. |
| `HEALTH_PASSPORT_ISSUE_RATE_PER_MIN` | `20` | Tokens a patient may issue per minute. |
| `HEALTH_PASSPORT_REDEEM_RATE_PER_MIN` | `60` | Redeem calls per provider organisation per minute. |
| `HEALTH_PASSPORT_REDEEM_RATE_IP_PER_MIN` | `120` | Per client address, checked before any crypto. |

Existing variables reused: `COMMISSION_STATEMENT_ORG_KEY_MASTER`, `COMMISSION_STATEMENT_ORG_SECRETS`, `COMMISSION_STATEMENT_CLINIC_AUTH` (partner credentials), `FIELD_ENCRYPTION_KEY` (the pseudonym key is derived from it and survives passport key rotation), `RATE_LIMIT_STORE`.

## What the Kiorly side must do

1. **Scan**: read the QR text (it is the token) with the device camera; never store or log it.
2. **Call** `POST /partner/passport/redeem` signed as above, with the product and the fields it needs for registration. Show the staff member "waiting for the patient to approve on their phone" on `202` and poll `GET /partner/passport/approvals/:id` every `pollAfterSeconds` until `200`.
3. **Match, never merge by passport data alone**: feed the returned fields into the product's own matcher (`@kiorex/patient-identity` `matchRecords`; a name, date of birth and phone can never produce `VERIFIED_EXISTING`). Store `kiorexPatientRef` on the local patient record so a later scan finds the same person (it is stable for this provider).
4. Treat the data as minimal demographics: do not ask for more fields than the visit needs, and show staff which fields were not granted.
5. **Radiology** authenticates with a registered `RADIOLOGY` partner client (added 30 Nov 2026) and uses the same two routes.

## Limits and known gaps

- No push notification to the patient when a request arrives: the app and web poll every 4 s while open. A messaging template is a follow-up (messaging adapters are mocked).
- The QR refresh on the client does not revoke the previous unused token (it expires within 15 s).
- A provider display name is supplied by the (authenticated) provider and is unverified text; ids are always shown with it.
- Clinic per-organisation mode (`COMMISSION_STATEMENT_CLINIC_AUTH=per_org`, key from `clinicOrgSecret`) is covered by an integration test for `redeem` and `approvals/:id`; a Radiology centre is registered once by ops (client key, secret, base URL is informational).
- Safe boot: without `HEALTH_PASSPORT_KEYS` in production the flag may be ON but every route answers 503; set the key before turning the passport on for patients.
- A dependant has no phone or national id of their own: the guardian's phone is returned with `contactIsGuardian: true`.
- Flag OFF also blocks the patient's revoke routes (the flag guard is class level); stored grants stay.
- Thresholds, grant lifetime and field lists are defaults awaiting counsel review (PDPL, Law 151/2020); no compliance is claimed.
- The OpenAPI file and `Docs/API.md` were regenerated and so also contain unrelated routes that were missing from the committed copies.
