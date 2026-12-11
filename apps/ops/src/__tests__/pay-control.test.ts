import { describe, expect, it } from "vitest";
import type { ControlPlaneDoc } from "@/api/payControl";
import { actionsFor, grantUsable, missingLayers, money, move, safeRef, successByAccount, toMinor, withLifecycle, withMerchantLink, withRuleOrder } from "@/lib/payControl";
import { canOpen } from "@/lib/roleAccess";

const L = { implemented: true, documented: true, countryAvailable: true, merchantEnabled: true, contractApproved: true, sandboxVerified: true, productionApproved: false, operational: true };
const doc = (): ControlPlaneDoc => ({
  schemaVersion: 1, legalEntities: [{ id: "le_eg", name: "Kiorly Egypt", country: "EG" }], providers: [{ id: "paymob", adapter: "paymob", adapterVersion: "1.0.0", displayName: "Paymob" }],
  providerAccounts: [
    { id: "pa_a", providerId: "paymob", legalEntityId: "le_eg", environment: "SANDBOX", lifecycle: "ACTIVE", countries: ["EG"], currencies: ["EGP"], operatingModels: ["MARKETPLACE"], ownership: "PLATFORM", secretRefs: { apiKey: "secret:/kiorex/test/paymob-api-key" }, capabilities: [{ capability: "HOSTED_CHECKOUT", methods: ["card"], layers: L }] },
    { id: "pa_b", providerId: "paymob", legalEntityId: "le_eg", environment: "LIVE", lifecycle: "DISABLED", countries: ["EG"], currencies: ["EGP"], operatingModels: ["MARKETPLACE"], ownership: "PLATFORM", secretRefs: {}, capabilities: [] },
  ],
  merchants: [{ id: "m1", tenantRef: "t1", product: "clinic", country: "EG", operatingModel: "MARKETPLACE", status: "ACTIVE", kybStatus: "APPROVED", accounts: [{ providerAccountId: "pa_a", status: "ACTIVE" }] }],
  countryProfiles: [], routing: { label: "r1", defaultStrategy: "PRIORITY", rules: [{ id: "eg", match: { country: "EG" }, order: ["pa_a", "pa_b"] }] }, overrides: [], restrictions: [],
});

describe("Payment Control Center helpers", () => {
  it("offers only the lifecycle moves the API allows", () => {
    const active = Object.fromEntries(actionsFor("ACTIVE").map((a) => [a.action, a.allowed]));
    expect(active).toEqual({ activate: false, suspend: true, drain: true, disable: true, retire: false });
    expect(actionsFor("DISABLED").find((a) => a.action === "retire")!.allowed).toBe(true);
    expect(actionsFor("RETIRED").every((a) => !a.allowed)).toBe(true); // retired is final
  });

  it("a lifecycle proposal changes one account and nothing else (the input is not mutated)", () => {
    const d = doc(); const next = withLifecycle(d, "pa_a", "SUSPENDED");
    expect(next.providerAccounts[0]!.lifecycle).toBe("SUSPENDED"); expect(d.providerAccounts[0]!.lifecycle).toBe("ACTIVE");
    expect({ ...next, providerAccounts: [] }).toEqual({ ...d, providerAccounts: [] }); expect(next.providerAccounts[1]).toEqual(d.providerAccounts[1]);
    expect(withLifecycle(d, "pa_b", "RETIRED").providerAccounts[1]!.retiredAt).toBeTruthy();
    expect(() => withLifecycle(d, "nope", "ACTIVE")).toThrow();
  });

  it("merchant link and routing order proposals", () => {
    expect(withMerchantLink(doc(), "m1", "pa_a", "SUSPENDED").merchants[0]!.accounts[0]!.status).toBe("SUSPENDED");
    expect(withRuleOrder(doc(), "eg", ["pa_b", "pa_a"]).routing.rules[0]!.order).toEqual(["pa_b", "pa_a"]);
    expect(move(["a", "b", "c"], 0, 1)).toEqual(["b", "a", "c"]); expect(move(["a", "b"], 0, -1)).toEqual(["a", "b"]);
  });

  it("eligibility: all eight layers, production approval only for LIVE", () => {
    const g = doc().providerAccounts[0]!.capabilities[0]!;
    expect(grantUsable(g, "SANDBOX")).toBe(true); expect(grantUsable(g, "LIVE")).toBe(false); expect(missingLayers(g, "LIVE")).toEqual(["productionApproved"]);
    expect(grantUsable({ ...g, layers: { ...L, operational: false } }, "SANDBOX")).toBe(false);
  });

  it("money in the currency's own digits, Western digits in Arabic", () => {
    expect(money(12345, "EGP")).toBe("123.45 EGP"); expect(money(12345, "KWD")).toBe("12.345 KWD"); expect(money(500, "JPY")).toBe("500 JPY");
    expect(money(12345, "EGP", "ar")).toBe("123.45 EGP"); expect(money(null, "EGP")).toBe("-");
    expect(toMinor("12.5", "EGP")).toBe(1250); expect(toMinor("1.234", "KWD")).toBe(1234); expect(toMinor("1.234", "EGP")).toBeNaN(); expect(toMinor("-1", "EGP")).toBeNaN();
  });

  it("success rate ignores unfinished attempts and is null (not 0) when nothing finished", () => {
    const r = successByAccount([{ providerAccountId: "a", state: "SUCCEEDED", count: 3 }, { providerAccountId: "a", state: "FAILED", count: 1 }, { providerAccountId: "a", state: "UNKNOWN", count: 2 }, { providerAccountId: "b", state: "STARTED", count: 1 }]);
    expect(r.find((x) => x.id === "a")).toMatchObject({ total: 6, rate: 75, unknown: 2 }); expect(r.find((x) => x.id === "b")!.rate).toBeNull();
  });

  it("never prints something that is not a secret reference", () => {
    expect(safeRef("secret:/kiorex/test/paymob-api-key")).toBe("secret:/kiorex/test/paymob-api-key"); expect(safeRef("env:PAYMOB_KEY")).toBe("env:PAYMOB_KEY");
    expect(safeRef("sk_live_abc123")).toBe("••••"); expect(safeRef("/kiorex/bare")).toBe("••••");
  });

  it("route gate: ops and finance read the Control Center; other departments and Kiorly roles cannot", () => {
    for (const r of ["super_admin", "ops_admin", "finance"]) expect(canOpen([r], "/pay-control/governance")).toBe(true);
    for (const r of ["support", "marketing", "sales", "legal", "hr", "growth_admin", "kiorly_finance", "kiorly_admin"]) expect(canOpen([r], "/pay-control")).toBe(false);
  });
});
