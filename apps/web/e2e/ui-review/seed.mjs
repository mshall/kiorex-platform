// Review data on the PRIVATE stack only (private-stack.mjs): providers synced from the fake Clinic, and TEST-FIXTURE gate rows for the patient-facing
// launch-locked flags so every screen can be reviewed. Throwaway database; nothing here touches a shared or real environment.
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SignJWT, importJWK } from "jose";

const here = path.dirname(fileURLToPath(import.meta.url));
const s = JSON.parse(readFileSync(path.join(here, ".state", "issuer-key.json"), "utf8"));
const key = await importJWK(s.privateJwk, "RS256");
const tok = (sub, roles) => new SignJWT({ kx_roles: roles, name: sub, phone_number: "+201000000900", acr: "mfa", amr: ["otp"] }).setProtectedHeader({ alg: "RS256", kid: "ui-review" }).setIssuer(s.issuer).setAudience("kiorex-api").setSubject(sub).setIssuedAt().setExpirationTime("1h").sign(key);
const admin = { authorization: `Bearer ${await tok("ui_super_admin", ["super_admin", "ops_admin"])}`, "content-type": "application/json" };
const FLAGS = ["kiorex.diagnostic_wallet", "kiorex.lab_bookings", "kiorex.lab_compare", "kiorex.lab_orders", "kiorex.pharmacy_orders", "kiorex.telemedicine", "kiorex.home_visits", "kiorex.category.nursing", "kiorex.category.physiotherapy", "kiorex.visit_tracking", "kiorex.record_vault", "kiorex.reviews", "kiorex.health_passport", "kiorex.family_accounts", "kiorex.pay_deposits", "growth.ssr_public_pages", "growth.seo_landing_pages", "growth.loyalty", "growth.patient_referral", "growth.rewards", "growth.corporate"];
for (const f of FLAGS) {
  const r = await fetch(`${s.api}/api/v1/admin/flags/${f}/gate`, { method: "PUT", headers: admin, body: JSON.stringify({ gateId: "UI-REVIEW-FIXTURE-NOT-A-REAL-GATE", approver: "ui review fixture (not a human approval)", approvedOn: "2027-01-01", documentUrl: "https://example.test/ui-review-fixture" }) });
  if (!r.ok) console.log(`gate ${f}: ${r.status} ${(await r.text()).slice(0, 120)}`);
}
const sync = await fetch(`${s.api}/api/v1/admin/providers/sync?full=true`, { method: "POST", headers: admin });
console.log("[ui] gates recorded; provider sync", sync.status, (await sync.text()).slice(0, 160));
