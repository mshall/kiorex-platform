import { bookingCancellable, referralBookable, referralDisplayState, refusalKey } from "./imaging";
import { cleanCode, linkErrorKey, linkFormValid, nextVisit, planProgress, showTotal, sortPlans, type DentalPlan } from "./dental";

const NOW = Date.parse("2027-01-10T10:00:00Z");
const future = "2027-02-01T00:00:00Z", past = "2027-01-01T00:00:00Z";

describe("imaging helpers (same rules as the app)", () => {
  it("only an issued, unbooked, in-date referral is bookable; a past-dated one reads as expired", () => {
    expect(referralBookable({ status: "ISSUED", booked: false, validUntil: future }, NOW)).toBe(true);
    expect(referralBookable({ status: "ISSUED", booked: true, validUntil: future }, NOW)).toBe(false);
    expect(referralBookable({ status: "ISSUED", booked: false, validUntil: past }, NOW)).toBe(false);
    expect(referralDisplayState({ status: "ISSUED", booked: false, validUntil: past }, NOW)).toBe("EXPIRED");
    expect(referralDisplayState({ status: "ISSUED", booked: true, validUntil: future }, NOW)).toBe("BOOKED");
    expect(referralDisplayState({ status: "SUPERSEDED", booked: false, validUntil: future }, NOW)).toBe("SUPERSEDED");
  });
  it("a booking can be cancelled only while confirmed or requested and still ahead", () => {
    expect(bookingCancellable({ status: "CONFIRMED", slotStartsAt: future }, NOW)).toBe(true);
    expect(bookingCancellable({ status: "CONFIRMED", slotStartsAt: past }, NOW)).toBe(false);
    expect(bookingCancellable({ status: "CANCELLED", slotStartsAt: future }, NOW)).toBe(false);
  });
  it("known refusals get their own message, anything else the generic one", () => {
    expect(refusalKey("SLOT_UNAVAILABLE")).toBe("imaging.err.SLOT_UNAVAILABLE");
    expect(refusalKey("REFERRAL_EXPIRED")).toBe("imaging.err.REFERRAL_EXPIRED");
    expect(refusalKey("HTTP_500")).toBe("imaging.bookFailed");
    expect(refusalKey(undefined)).toBe("imaging.bookFailed");
  });
});

describe("dental helpers (same rules as the app)", () => {
  const plan = (state: string, version: number, totalMinor: number | null = 100): DentalPlan => ({ id: `${state}${version}`, version, state, totalMinor, currency: "EGP", phases: [{ phase: 1, items: [{ id: "a", procedureCode: "KD-EXAM", status: "DONE", sessionsPlanned: 1, sessionsDone: 1, priceMinor: 1 }, { id: "b", procedureCode: "KD-RCT", status: "PLANNED", sessionsPlanned: 2, sessionsDone: 0, priceMinor: null }] }] });
  it("codes keep letters, digits and dashes, upper-cased (the API accepts dashes)", () => {
    expect(cleanCode(" dental-ok ")).toBe("DENTAL-OK");
    expect(cleanCode("ab 12 cd")).toBe("AB12CD");
    expect(linkFormValid("clinic-1", "DENTAL-OK")).toBe(true);
    expect(linkFormValid("", "DENTAL-OK")).toBe(false);
    expect(linkFormValid("clinic 1", "DENTAL-OK")).toBe(false);
    expect(linkFormValid("clinic-1", "AB")).toBe(false);
  });
  it("plans needing a decision come first; progress counts done items; an unpriced plan hides its total", () => {
    expect(sortPlans([plan("COMPLETED", 1), plan("PRESENTED", 1), plan("ACCEPTED", 2)]).map((p) => p.state)).toEqual(["PRESENTED", "ACCEPTED", "COMPLETED"]);
    expect(planProgress(plan("IN_PROGRESS", 1))).toEqual({ done: 1, total: 2 });
    expect(showTotal(plan("PRESENTED", 1, null))).toBe(false);
  });
  it("the next visit is the earliest booked one still ahead", () => {
    const h = { appointments: [{ id: "1", start: "2027-03-01T09:00:00Z", end: "", state: "BOOKED", reason: "" }, { id: "2", start: "2027-02-01T09:00:00Z", end: "", state: "CANCELLED", reason: "" }, { id: "3", start: "2027-01-05T09:00:00Z", end: "", state: "BOOKED", reason: "" }] };
    expect(nextVisit(h, NOW)?.id).toBe("1");
  });
  it("link errors map to the three messages", () => {
    expect(linkErrorKey("LINK_CODE_INVALID")).toBe("LINK_CODE_INVALID");
    expect(linkErrorKey("FEATURE_DISABLED")).toBe("UNAVAILABLE");
    expect(linkErrorKey("HTTP_500")).toBe("GENERIC");
  });
});
