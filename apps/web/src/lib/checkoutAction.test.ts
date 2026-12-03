import { expired, isFinalState, isPaidState, normaliseAction, pickInstructions, pollDelayMs, safeUrl, webCannotComplete } from "./checkoutAction";

const I = { en: "Pay at any Fawry outlet", ar: "ادفع في أي منفذ" };

describe("checkout actions (pay-contract CheckoutAction)", () => {
  it("an unknown, empty or malformed action is pending, never success or a link", () => {
    expect(normaliseAction(undefined)).toEqual({ type: "pending", pollAfterMs: 5000 });
    expect(normaliseAction({ type: "teleport", url: "https://x.test" })).toEqual({ type: "pending", pollAfterMs: 5000 });
    expect(normaliseAction({ type: "cash_reference", reference: "123" })).toEqual({ type: "pending", pollAfterMs: 5000 }); // no amount or instructions
    expect(normaliseAction({ type: "qr" }).type).toBe("pending");
  });
  it("redirects and challenges leave the site only over https (http only for a local host)", () => {
    expect(normaliseAction({ type: "redirect", url: "javascript:alert(1)" }).type).toBe("pending");
    expect(normaliseAction({ type: "redirect", url: "http://evil.test/pay" }).type).toBe("pending");
    expect(normaliseAction({ type: "redirect", url: "https://pay.example.test/s/1", method: "POST", fields: { a: "1" } })).toEqual({ type: "redirect", url: "https://pay.example.test/s/1", method: "POST", fields: { a: "1" } });
    expect(normaliseAction({ type: "auth_challenge", url: "http://evil.test" }).type).toBe("pending");
    expect(normaliseAction({ type: "auth_challenge", url: "https://acs.example.test/3ds" })).toEqual({ type: "auth_challenge", url: "https://acs.example.test/3ds" });
    expect(safeUrl("http://localhost:4977/api/v1/pay/fake-checkout/x")).toBe(true);
  });
  it("cash reference, bank transfer, QR, terminal and pending keep their fields; pending polls between 1 and 60 s", () => {
    expect(normaliseAction({ type: "cash_reference", reference: "7788", amountMinor: 15000, currency: "EGP", instructions: I })).toMatchObject({ type: "cash_reference", reference: "7788" });
    expect(normaliseAction({ type: "bank_transfer", reference: "pay_1", amountMinor: 1, currency: "EGP", instructions: I, accountMasked: "****1234" })).toMatchObject({ accountMasked: "****1234" });
    expect(normaliseAction({ type: "qr", kind: "LINK", content: "https://x.test/q" })).toEqual({ type: "qr", kind: "LINK", content: "https://x.test/q" });
    expect(normaliseAction({ type: "terminal", terminalId: "t1", displayMessage: I })).toMatchObject({ terminalId: "t1" });
    expect(normaliseAction({ type: "pending", pollAfterMs: 10 })).toEqual({ type: "pending", pollAfterMs: 5000 });
    expect(normaliseAction({ type: "pending", pollAfterMs: 600_000 })).toEqual({ type: "pending", pollAfterMs: 60_000 });
  });
  it("polling: never once final or while choosing a method; the action's hint while pending", () => {
    expect(pollDelayMs("SUCCEEDED", { type: "none" })).toBe(false);
    expect(pollDelayMs("REQUIRES_METHOD", { type: "none" })).toBe(false);
    expect(pollDelayMs("PROCESSING", { type: "pending", pollAfterMs: 3000 })).toBe(3000);
    expect(pollDelayMs("REQUIRES_ACTION", { type: "redirect", url: "https://x.test" })).toBe(5000);
    expect(pollDelayMs("UNKNOWN", { type: "pending", pollAfterMs: 5000 })).toBe(5000); // unknown is never shown as failed
    expect(isFinalState("UNKNOWN")).toBe(false);
    expect(isPaidState("AUTHORIZED")).toBe(true);
    expect(isPaidState("FAILED")).toBe(false);
  });
  it("expiry, language and what the web cannot finish", () => {
    expect(expired({ type: "qr", kind: "PROVIDER", content: "x", expiresAt: "2020-01-01T00:00:00Z" })).toBe(true);
    expect(expired({ type: "none" })).toBe(false);
    expect(pickInstructions(I, "ar")).toBe(I.ar);
    expect(pickInstructions(I, "en-GB")).toBe(I.en);
    expect(webCannotComplete({ type: "mobile_sdk_init", sdk: "x", payload: {} })).toBe(true);
    expect(webCannotComplete({ type: "auth_challenge" })).toBe(true);
    expect(webCannotComplete({ type: "auth_challenge", url: "https://x.test" })).toBe(false);
  });
});
