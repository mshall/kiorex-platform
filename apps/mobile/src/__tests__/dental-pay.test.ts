import { actionFor, amountToSend, dentalPaid, dentalPayFinal, dentalPayKey } from "@/modules/dental/pay";
import en from "@/i18n/locales/en.json";
import ar from "@/i18n/locales/ar.json";

describe("dental invoice payments (patient)", () => {
  it("amount: empty = everything payable, a part up to payable, never more", () => {
    expect(amountToSend("", 100000)).toEqual({ ok: true }); expect(amountToSend("", 0)).toEqual({ ok: false });
    expect(amountToSend("500", 100000)).toEqual({ ok: true, amountMinor: 50000 }); expect(amountToSend("1000", 100000)).toEqual({ ok: true, amountMinor: undefined });
    expect(amountToSend("1000.01", 100000).ok).toBe(false); expect(amountToSend("abc", 100000).ok).toBe(false); expect(amountToSend("0", 100000).ok).toBe(false);
  });
  it("renders the server action, else the https payment link while waiting, else pending", () => {
    expect(actionFor({ nextAction: { type: "qr", kind: "PROVIDER", content: "x" } }, null).type).toBe("qr");
    expect(actionFor({ nextAction: null }, { payUrl: "https://pay.example.test/l/1", status: "REQUIRES_ACTION" })).toEqual({ type: "redirect", url: "https://pay.example.test/l/1" });
    expect(actionFor(null, { payUrl: "http://evil.example.com", status: "REQUIRES_ACTION" }).type).toBe("pending");
    expect(actionFor(null, { payUrl: "https://pay.example.test/l/1", status: "PROCESSING" }).type).toBe("pending");
  });
  it("paid only from SUCCEEDED or PARTIALLY_REFUNDED; keys are valid", () => {
    expect(dentalPaid("SUCCEEDED")).toBe(true); expect(dentalPaid("PROCESSING")).toBe(false); expect(dentalPayFinal("FAILED")).toBe(true); expect(dentalPayFinal("REQUIRES_ACTION")).toBe(false);
    expect(dentalPayKey("inv/1", 0)).toMatch(/^[A-Za-z0-9_.:-]{8,120}$/);
  });
  it("has EN and AR copy with the same keys", () => {
    const keys = (o: unknown, p = ""): string[] => (o && typeof o === "object" ? Object.entries(o).flatMap(([k, v]) => keys(v, p ? `${p}.${k}` : k)) : [p]);
    expect(keys((ar as never as { dentalPay: object }).dentalPay).sort()).toEqual(keys((en as never as { dentalPay: object }).dentalPay).sort());
  });
});
