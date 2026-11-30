# Imaging marketplace (R-P0-10)

Status: **built behind the launch-locked flag `kiorex.radiology_bookings` (default OFF), against a MOCKED radiology adapter.** No real Kiorly Radiology endpoint, key or partner registration is wired, nothing is deployed, all data is synthetic (`Mock ...` names, `MOCK-` licence numbers). Code: `apps/api/src/imaging/`. Programme backlog: `_docs/radiology/RAD_BACKLOG.md`.

## What it does

| Part | Behaviour |
|---|---|
| Provider verification | `ImagingFacilityRecord`. A sync from the radiology product creates centres as `NOT_VERIFIED` and never verifies. Ops decide with maker-checker (`/admin/imaging/facility-review`): one user proposes APPROVE / REJECT / SUSPEND / REINSTATE / REVOKE, a DIFFERENT user confirms, the change and its audit row are one transaction. APPROVE is refused without a facility licence in date. A VERIFIED centre whose licence date passes is EXPIRED on read, with no edit. Ionising modalities (XR, CT, MG, DX, NM, PT, FL, BMD, OPG, CBCT, CEPH) are listable only with a valid radiation licence; US and MR do not need one. |
| Search and listing | `GET /imaging/facilities` lists verified centres and the modalities each may be listed for. `GET /imaging/facilities/:id/services` keeps a service only when `marketplaceDecision` accepts new intake. An unverified centre looks exactly like a missing one (404). |
| Switching | `marketplaceDecision` in `imaging-core.ts` restates the rule of `kiorly-radiology/packages/vertical-framework` (`operating-mode.ts`): the flag, then organisation, branch, department and service switches; **most restrictive wins**, every OFF level is reported. The framework is another repository, so the rule is pinned by unit tests here (a shared package is R-P1-9). Switching a level OFF never cancels work in progress: booked examinations stay readable and cancellable. |
| Booking | `POST /imaging/bookings {facilityId, serviceId, slotStartsAt, referralId}`. **Self-booking is blocked for every modality** (FD-R03, a frozen literal table): no referral is `403 REFERRAL_REQUIRED` and nothing reaches the centre. The referral must be ISSUED, unexpired, of the same modality and the same patient (someone else's referral is a 404), and unbooked (one booking per referral version, claimed atomically). The centre gets the referral id, version and digest and re-verifies them; no patient name travels. |
| No money | A booking records no price, payment, fee or commission. FD-R05 (price display, commission, funds flow) is a counsel gate. |

## Contracts 1.19.0 events

| Event | Handling |
|---|---|
| `RadiologyReferralIssued` (Clinic, kiorly webhook) | Stored for a LINKED patient only (none or ambiguous link: not stored), only while the flag is ON. Immutable row per (referralId, version); an older ISSUED version becomes SUPERSEDED. The consent token and the opaque referral reference are never stored. |
| `RadiologyReferralCancelled` / `RadiologyReferralSuperseded` (Clinic) | Issuing clinic only. Cancels or supersedes the referral; an unfinished booking made on it is cancelled, the centre is told through the port, the patient books again against the current referral. |
| `RadiologyReportReleased` / `RadiologyCriticalFindingEscalated` (radiology) | **Implemented in the service (`onReportReleased`, `onCriticalEscalated`) but NOT routed from the webhook.** The webhook route cannot tell which secret signed an event, so routing them today would let a Clinic-signed forgery mark a report released. They wait for a signed radiology webhook source in the partner registry. Report release keeps only ids and a hash of the sealed content hash, never report text, and matches only a patient's single open booking (no guessing). A test proves the Clinic channel cannot release a report. |

The platform still vendors `@kiorex/contracts` 1.18.0 (`vendor/`), so event type names and the flag key are local string constants with a TODO, the same approach as `dental.marketplace`. Moving to the 1.19.0 / 1.20.0 tarball changes `package.json` and the lockfile and was left to avoid colliding with other sessions' uncommitted work in this tree.

## Mocked adapter

`ImagingPort` (`imaging.port.ts`) is the only way the marketplace reaches a centre: facilities, services (with the four switches), slots, idempotent `book` on `sourceRef`, `cancel`, `relayReferralEvent`. `MockImagingAdapter` is in memory, can simulate an outage or a refusal, and applies the centre's own switch check and referral check like the real product would. Replace it behind the `IMAGING_PORT` token with a real adapter after counsel and FD-R05; the service does not change.

## Not built (and why)

- Real Kiorly Radiology adapter and signed webhook source (needs partner registration and keys: out of scope, no secrets).
- Payment, price display, commission, settlement, invoices (FD-R05, counsel).
- Patient web, mobile and ops screens (API only in this change); patient notifications for referral and booking events.
- Real flag key in `@kiorex/contracts` (vendor 1.20.0 or later) and the radiology flags `radiology.enabled` / `radiology.marketplace` on the centre side.
- The Egyptian self-booking allow-list (FD-R03 regulatory input; stays empty, so every modality needs a referral).
- Ordering a radiology referral from Kiorex telemedicine (Clinic issues referrals today).

## Tests

`src/imaging/imaging-core.unit.spec.ts` (22 tests: switch decision, self-booking table, verification and licence rules, referral gate, flag, mock adapter) and `test/imaging-marketplace.int.spec.ts` (21 tests: flag OFF, maker-checker, expiry, each of the four switches, referral-gated booking, supersede/cancel, IDOR, outage, in-flight survival, report events). `test/flag-off.contract.int.spec.ts` carries the flag-OFF action. Mutation checked: letting XR self-book or dropping the branch switch fails 3 integration tests.

Run: `npm run test:unit -w apps/api` and `npx jest --selectProjects integration --runInBand --testPathPatterns imaging` (needs the local Postgres the harness uses).
