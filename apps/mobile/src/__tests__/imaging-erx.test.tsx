import { bookingCancellable, referralBookable, referralDisplayState } from "@/modules/imaging/api";
import { choiceErrorKey, rxDisplayState, validityDaysLeft } from "@/modules/erx/api";
import en from "@/i18n/locales/en.json";
import ar from "@/i18n/locales/ar.json";

const NOW = Date.parse("2026-11-30T10:00:00Z");
const day = (n: number) => new Date(NOW + n * 86_400_000).toISOString();

describe("imaging referrals", () => {
  it("books only an ISSUED, unbooked, unexpired referral", () => {
    expect(referralBookable({ status: "ISSUED", booked: false, validUntil: day(3) }, NOW)).toBe(true);
    for (const r of [{ status: "CANCELLED", booked: false, validUntil: day(3) }, { status: "SUPERSEDED", booked: false, validUntil: day(3) }, { status: "ISSUED", booked: true, validUntil: day(3) }, { status: "ISSUED", booked: false, validUntil: day(-1) }]) expect(referralBookable(r, NOW)).toBe(false);
  });
  it("shows an overdue ISSUED referral as expired and a booked one as booked", () => {
    expect(referralDisplayState({ status: "ISSUED", booked: false, validUntil: day(-1) }, NOW)).toBe("EXPIRED");
    expect(referralDisplayState({ status: "ISSUED", booked: true, validUntil: day(2) }, NOW)).toBe("BOOKED");
    expect(referralDisplayState({ status: "SUPERSEDED", booked: false, validUntil: day(2) }, NOW)).toBe("SUPERSEDED");
  });
  it("cancels only a future confirmed booking", () => {
    expect(bookingCancellable({ status: "CONFIRMED", slotStartsAt: day(1) }, NOW)).toBe(true);
    expect(bookingCancellable({ status: "CONFIRMED", slotStartsAt: day(-1) }, NOW)).toBe(false);
    expect(bookingCancellable({ status: "CANCELLED", slotStartsAt: day(1) }, NOW)).toBe(false);
  });
});

describe("eRx state", () => {
  it("issuer cancel and replace win over validity", () => {
    expect(rxDisplayState({ rxState: "CANCELLED", validUntil: day(5) }, NOW)).toBe("CANCELLED");
    expect(rxDisplayState({ rxState: "SUPERSEDED" }, NOW)).toBe("SUPERSEDED");
    expect(rxDisplayState({ validUntil: day(-1) }, NOW)).toBe("EXPIRED");
    expect(rxDisplayState({ validUntil: null }, NOW)).toBe("ACTIVE");
  });
  it("counts days left and maps unknown server codes to GENERIC", () => {
    expect(validityDaysLeft(day(2), NOW)).toBe(2); expect(validityDaysLeft(day(-1), NOW)).toBeNull(); expect(validityDaysLeft(undefined, NOW)).toBeNull();
    expect(choiceErrorKey("RX_ALREADY_DISPENSED")).toBe("RX_ALREADY_DISPENSED"); expect(choiceErrorKey("WEIRD")).toBe("GENERIC");
  });
});

describe("imaging and rx strings", () => {
  const keys = (o: unknown, p = ""): string[] => (o && typeof o === "object" ? Object.entries(o).flatMap(([k, v]) => keys(v, p ? `${p}.${k}` : k)) : [p]);
  it("exist in English and Arabic with the same keys (plural suffixes aside)", () => {
    const norm = (l: string[]) => [...new Set(l.map((k) => k.replace(/_(zero|one|two|few|many|other)$/, "")))].sort();
    for (const ns of ["imaging", "rx"] as const) expect(norm(keys((ar as never)[ns]))).toEqual(norm(keys((en as never)[ns])));
  });
});
