# Internal back-office roles and dashboards

Founder request, 3 Dec 2026: every internal department of Kiorex and Kiorly has its own least-privilege role and its own dashboard as the landing page of the ops console (`admin.<env>.kiorex.com` for the Kiorex marketplace, `admin.<env>.kiorly.com` for the Kiorly products).

**Source of truth:** `apps/api/src/auth/internal-roles.ts`. The console table `apps/ops/src/lib/roleAccess.ts` mirrors it, and `apps/api/test/internal-roles.int.spec.ts` fails when either table or this document drifts.

## Matrix (generated; do not edit by hand)

<!-- role-matrix:start -->
| Role | Brand | Department | Deny by default | Step-up | Dashboards | Routes beyond @Roles |
|---|---|---|---|---|---|---|
| `super_admin` | kiorex | super | no | no | operations, marketing, sales, finance, legal, hr, support, access-review | 0 |
| `ops_admin` | kiorex | operations | no | no | operations | 0 |
| `finance` | kiorex | finance | no | yes | finance | 0 |
| `support` | kiorex | support | no | no | support | 0 |
| `growth_admin` | kiorex | growth | no | no | marketing | 0 |
| `marketing` | kiorex | marketing | yes | no | marketing | 32 |
| `pricing_publisher` | kiorex | marketing | yes | no | marketing | 11 |
| `sales` | kiorex | sales | yes | no | sales | 10 |
| `legal` | kiorex | legal | yes | yes | legal | 6 |
| `hr` | kiorex | hr | yes | yes | hr, access-review | 8 |
| `identity_provider_steward` | kiorex | operations | yes | no |  | 32 |
| `identity_org_steward` | kiorex | operations | yes | no |  | 32 |
| `identity_workforce_steward` | kiorex | operations | yes | no |  | 32 |
| `kiorly_admin` | kiorly | operations | yes | no | operations | 3 |
| `kiorly_ops` | kiorly | operations | yes | no | operations | 3 |
| `kiorly_marketing` | kiorly | marketing | yes | no | marketing | 17 |
| `kiorly_sales` | kiorly | sales | yes | no | sales | 8 |
| `kiorly_finance` | kiorly | finance | yes | yes | finance | 5 |
| `kiorly_legal` | kiorly | legal | yes | yes | legal | 4 |
| `kiorly_hr` | kiorly | hr | yes | yes | hr, access-review | 8 |
| `kiorly_support` | kiorly | support | yes | no | support | 4 |
<!-- role-matrix:end -->

Regenerate it with `npx tsx -e "import('./src/auth/internal-roles.ts').then(m=>console.log(m.roleMatrixTable()))"` in `apps/api`.

## Rules

- **Deny by default.** The new department roles (`marketing`, `sales`, `legal`, `hr` and every `kiorly_*` role) reach only the routes in their allow-list. Their allow-list replaces `@Roles` for them, exactly like the Kiorly roles of ADR-062. A new route is closed to them until someone lists it, and the generated test sweeps the whole route table.
- **Brands never mix.** `kiorly_*` roles are the Kiorly family: a token that holds one of them together with any Kiorex role is refused everywhere (`FORBIDDEN_MIXED_ROLES`).
- **Existing roles unchanged.** `super_admin`, `ops_admin`, `finance`, `support` and `growth_admin` keep their `@Roles` behaviour.
- **Dashboards.** `GET /api/v1/admin/internal/dashboards/:key?brand=` returns aggregates only: counts, sums and references. No dashboard returns a patient identifier. Every view is audited (`internal.dashboard_viewed`) and therefore sealed in the audit chain. A source that does not exist yet (support tickets, a DPA register, content, SEO settings until they ship) is shown as **not built**, never as zero.
- **Step-up.** HR offboarding, access-review attestation and the legal seal verification need a fresh Passport MFA step-up: `acr=urn:kiorex:acr:mfa` and `auth_time` no older than 5 minutes. Without it the API answers `401 STEP_UP_REQUIRED`, and the console sends the person back through Passport sign-in with TOTP.
- **HR.** HR keeps the internal staff directory and access reviews of its own brand. HR never grants `super_admin`, and only a super admin grants an HR role. The actual `kx_roles` grant still happens in Passport.
- **Support.** The safe lookup takes a booking, order, payment, join-request or partner reference and answers with a masked status card. It never returns a name, phone or national id, and every lookup is audited.
- **SEO settings.** These routes belong to the SEO settings work, agreed with that session on 3 Dec 2026. Write access per surface is `marketing` for `kiorex-marketplace` and `kiorly_marketing` for `kiorly-site`. The routes are live on main since 3 Dec 2026 (kiorex-platform b211345c) and are checked by the drift test like every other entry.

## Demo users (local dev and kx-test, synthetic)

Each department has one synthetic account in `kiorex-account/config/seed-users.json`, named "Demo …" and with a `+2010000090xx` number. Sign-in is the dev OTP plus a TOTP whose secret is generated per machine (git-ignored `.local/totp-secrets.json`). See `kiorex-account/Docs/DEMO_ACCOUNTS.md`. No real person is used, and no credential is committed.
