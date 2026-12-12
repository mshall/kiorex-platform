import { describe, expect, it } from "vitest";
import { CONSENT_CHANGED_EVENT, type StoredConsent } from "@/lib/consent";
import { readIds, startAnalytics } from "../analytics";

const consent = (analytics: boolean): StoredConsent => ({ v: 1, textVersion: "x", analytics, marketing: false, consentId: null, at: "2026-12-03T00:00:00Z" });
function page(json: string | null) {
  document.head.innerHTML = ""; document.body.innerHTML = json === null ? "" : `<script type="application/json" id="kx-analytics">${json}</script>`;
  const w = window as Window & { dataLayer?: unknown[]; __kxAnalytics?: boolean }; delete w.dataLayer; delete w.__kxAnalytics; return w;
}
const tags = () => [...document.head.querySelectorAll("script")].map((s) => s.getAttribute("src"));

describe("public analytics loader (consent-gated)", () => {
  it("reads only well-formed ids", () => {
    page('{"ga4":"G-TEST0000","gtm":"bad"}'); expect(readIds()).toEqual({ ga4: "G-TEST0000", gtm: null });
    page('{"ga4":"UA-1"}'); expect(readIds()).toBeNull(); page(null); expect(readIds()).toBeNull(); page("{not json"); expect(readIds()).toBeNull();
  });
  it("loads nothing without consent, and loads once a visitor says yes", () => {
    const w = page('{"ga4":"G-TEST0000"}');
    startAnalytics(window, document, () => null);
    expect(tags()).toEqual([]); expect(w.dataLayer).toBeUndefined();
    window.dispatchEvent(new CustomEvent(CONSENT_CHANGED_EVENT, { detail: consent(false) })); expect(tags()).toEqual([]);
    window.dispatchEvent(new CustomEvent(CONSENT_CHANGED_EVENT, { detail: consent(true) }));
    expect(tags()).toEqual(["https://www.googletagmanager.com/gtag/js?id=G-TEST0000"]);
    expect(w.dataLayer![0]).toEqual(["consent", "default", { ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied", analytics_storage: "granted" }]);
  });
  it("loads at once with a stored consent, only once, and nothing when no ids are configured", () => {
    page('{"gtm":"GTM-TEST00"}'); startAnalytics(window, document, () => consent(true)); startAnalytics(window, document, () => consent(true));
    expect(tags()).toEqual(["https://www.googletagmanager.com/gtm.js?id=GTM-TEST00"]);
    page(null); startAnalytics(window, document, () => consent(true)); expect(tags()).toEqual([]);
  });
});

describe("public analytics privacy configuration", () => {
  it("configures page_location without query or fragment, no google signals and no ad personalisation", () => {
    const w = page('{"ga4":"G-TEST0000"}');
    window.history.replaceState({}, "", "/ar/eg/doctors/dermatology?q=%D8%AF&token=abc#frag");
    startAnalytics(window, document, () => consent(true));
    const cfg = (w.dataLayer as unknown[][]).find((a) => a[0] === "config")![2] as Record<string, unknown>;
    expect(String(cfg.page_location)).not.toMatch(/[?#]/); expect(String(cfg.page_location)).toContain("/ar/eg/doctors/dermatology");
    expect(cfg.allow_google_signals).toBe(false); expect(cfg.allow_ad_personalization_signals).toBe(false);
    window.history.replaceState({}, "", "/");
  });
});
