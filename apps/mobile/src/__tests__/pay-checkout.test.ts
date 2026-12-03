import { fulfilmentDecision, planUiStep, validateCheckoutAction, type CheckoutAction } from "@/modules/pay/contract";
import { formatMinor } from "@/modules/pay/money";
import { isFinal, payErrorKey } from "@/modules/pay/api";
import en from "@/i18n/locales/en.json";
import ar from "@/i18n/locales/ar.json";

const I = { en: "x", ar: "س" };
describe("Kiorly Pay checkout (patient app)", () => {
  it("plans a UI step for every standard checkout action", () => {
    const cases: [CheckoutAction, string][] = [
      [{ type: "redirect", url: "https://pay.example.test/x" }, "navigate"], [{ type: "mobile_sdk_init", sdk: "wallet", payload: {} }, "start_sdk"],
      [{ type: "qr", kind: "PROVIDER", content: "000201" }, "show_qr"], [{ type: "cash_reference", reference: "123", amountMinor: 5000, currency: "EGP", instructions: I }, "show_reference"],
      [{ type: "bank_transfer", reference: "R1", amountMinor: 5000, currency: "EGP", instructions: I }, "show_reference"], [{ type: "auth_challenge", url: "https://acs.example.test" }, "navigate"],
      [{ type: "pending", pollAfterMs: 2000 }, "poll"], [{ type: "none" }, "done"],
    ];
    for (const [a, k] of cases) expect(planUiStep(a).kind).toBe(k);
  });
  it("refuses an http redirect and an action carrying a server secret", () => {
    expect(planUiStep({ type: "redirect", url: "http://evil.example.com" }).kind).toBe("invalid");
    expect(validateCheckoutAction({ type: "mobile_sdk_init", sdk: "x", payload: { k: "sk_live_123" } })).toContain("action must not carry a server secret");
  });
  it("an unknown action type is reported as such (rendered as pending), a malformed known one as invalid", () => {
    const u = planUiStep({ type: "something_new" } as never); expect(u.kind).toBe("invalid"); expect(u.kind === "invalid" && u.errors).toEqual(["unknown action type"]);
    const h = planUiStep({ type: "redirect", url: "http://x.example.com" }); expect(h.kind === "invalid" && h.errors).not.toContain("unknown action type");
  });
  it("never fulfils before the signed status", () => {
    expect(fulfilmentDecision({ status: "PROCESSING" })).toBe("WAIT"); expect(fulfilmentDecision({ status: "SUCCEEDED" })).toBe("FULFIL"); expect(fulfilmentDecision({ status: "FAILED" })).toBe("DO_NOT_FULFIL");
    expect(isFinal({ state: "UNKNOWN" })).toBe(false); expect(isFinal({ state: "SUCCEEDED" })).toBe(true); expect(fulfilmentDecision({ status: "AUTHORIZED", captureMode: "AUTO" })).toBe("WAIT");
  });
  it("formats integer minor units by ISO 4217 exponent with Western digits", () => {
    expect(formatMinor(150000, "EGP", "en")).toMatch(/1,500\.00/); expect(formatMinor(1234, "KWD", "ar")).toMatch(/1\.234/); expect(formatMinor(1234, "KWD", "ar")).not.toMatch(/[٠-٩]/);
  });
  it("errors map to a closed set", () => {
    expect(payErrorKey("METHOD_NOT_AVAILABLE")).toBe("METHOD_NOT_AVAILABLE"); expect(payErrorKey("WHATEVER")).toBe("GENERIC");
  });
  it("EN and AR pay strings have the same keys", () => {
    const keys = (o: unknown, p = ""): string[] => (o && typeof o === "object" ? Object.entries(o).flatMap(([k, v]) => keys(v, p ? `${p}.${k}` : k)) : [p]);
    expect(keys((ar as never as { pay: object }).pay).sort()).toEqual(keys((en as never as { pay: object }).pay).sort());
  });
});

describe("orchestrated deposit entry", () => {
  it("routes an orchestrated deposit to the payment screen instead of the hosted page", async () => {
    jest.resetModules();
    const open = jest.fn();
    jest.doMock("expo-web-browser", () => ({ openBrowserAsync: open, WebBrowserPresentationStyle: { PAGE_SHEET: "pageSheet" } }));
    jest.doMock("@/api/hooks", () => ({ qk: { booking: (id: string) => ["b", id], bookings: ["b"] }, useDepositCheckout: () => ({ mutateAsync: async () => ({ paymentId: "pay_9", checkoutUrl: "https://x.example.test", orchestrated: true }) }) }));
    jest.doMock("@tanstack/react-query", () => ({ useQueryClient: () => ({ setQueryData: jest.fn(), invalidateQueries: jest.fn() }) }));
    jest.doMock("react", () => ({ ...jest.requireActual("react"), useState: (v: unknown) => [v, jest.fn()], useCallback: (f: unknown) => f }));
    const { useDepositPay } = require("@/hooks/useDepositPay") as typeof import("@/hooks/useDepositPay"); // eslint-disable-line @typescript-eslint/no-require-imports
    expect(await useDepositPay().pay("bk_1")).toEqual({ payment: "pay_9" });
    expect(open).not.toHaveBeenCalled();
  });
});
