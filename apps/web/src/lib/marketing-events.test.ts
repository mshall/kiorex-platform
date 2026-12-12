import { describe, expect, it } from "vitest";
import { MARKETING_EVENTS, MARKETING_PROPS, bucket, marketingPayload, pushMarketingEvent, scrubUrl } from "./marketing-events";

describe("marketing analytics allowlist", () => {
  it("drops events that are not on the list", () => { expect(marketingPayload("patient_signed_in")).toBeNull(); expect(marketingPayload("")).toBeNull(); });
  it("keeps only enumerated property values", () => {
    expect(marketingPayload("search_started", { surface: "home", locale: "ar", variant: "B", result_bucket: bucket(7) })).toEqual({ event: "kx_search_started", surface: "home", locale: "ar", variant: "B", result_bucket: "6-20" });
  });
  it("never carries search terms, names, contacts, ids, free text or unknown keys", () => {
    const hostile = { q: "دكتورة جلدية في المعادي", query: "dermatology", surface: "دكتورة جلدية", locale: "ar-EG", email: "a@b.co", phone: "01012345678", patientId: "p_123", providerId: "d_1", name: "Amira", note: "headache", url: "/search?q=x", care_type: "diabetes", market: "SA", variant: "D", channel: "whatsapp:+2010" };
    expect(marketingPayload("results_viewed", hostile)).toEqual({ event: "kx_results_viewed" });
  });
  it("no allowed value looks like personal data", () => {
    for (const vals of Object.values(MARKETING_PROPS)) for (const v of vals) { expect(v).not.toMatch(/@|\d{6,}/); expect(v.length).toBeLessThan(20); }
    expect(MARKETING_EVENTS.every((e) => /^[a-z_]+$/.test(e))).toBe(true);
  });
  it("buckets counts", () => { expect([0, 1, 5, 6, 20, 21, 400].map(bucket)).toEqual(["0", "1-5", "1-5", "6-20", "6-20", "21+", "21+"]); });
  it("pushes only with a loaded (hence consented) tag", () => {
    const w = { dataLayer: [] as unknown[], __kxAnalytics: false } as unknown as Window & { dataLayer: unknown[]; __kxAnalytics: boolean };
    expect(pushMarketingEvent("home_viewed", { locale: "en" }, w)).toBe(false); expect(w.dataLayer).toEqual([]);
    w.__kxAnalytics = true; expect(pushMarketingEvent("home_viewed", { locale: "en" }, w)).toBe(true); expect(w.dataLayer).toEqual([{ event: "kx_home_viewed", locale: "en" }]);
    expect(pushMarketingEvent("nope" as never, {}, w)).toBe(false);
  });
});

describe("page URLs sent to the tag", () => {
  it("drop the query string and fragment (search terms, tokens)", () => {
    expect(scrubUrl("https://kiorly.com/ar/eg/doctors/dermatology?q=%D8%AF%D9%83%D8%AA%D9%88%D8%B1&area=maadi#x")).toBe("https://kiorly.com/ar/eg/doctors/dermatology");
    expect(scrubUrl("/search?q=headache")).toBe("/search");
  });
  it("mask identifier-like segments", () => {
    expect(scrubUrl("/visit-status/9f1c2ab7d3e44f0b8a11")).toBe("/visit-status/:id");
    expect(scrubUrl("/invite/AB12CD34")).toBe("/invite/:id");
    expect(scrubUrl("https://kiorly.com/en/eg/doctor/mona-fahmy")).toBe("https://kiorly.com/en/eg/doctor/mona-fahmy");
    expect(scrubUrl("/appointments/123456")).toBe("/appointments/:id");
  });
  it("is empty for garbage", () => { expect(scrubUrl("http://")).toBe(""); });
});
