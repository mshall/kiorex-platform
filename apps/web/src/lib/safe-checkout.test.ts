import { describe, expect, it } from "vitest";
import { safeCheckoutHref } from "./safe-checkout";

describe("checkout redirect guard (Kiorly Pay threat 5, browser side)", () => {
  it("allows only an https checkout or localhost in development; never javascript:, data:, plain http or credentials; listed hosts enforced", () => {
    expect(safeCheckoutHref("https://accept.psp.example/c", "")).toBe("https://accept.psp.example/c");
    for (const bad of ["javascript:alert(1)", "data:text/html,x", "http://accept.psp.example/c", "https://a:b@accept.psp.example/c"]) expect(safeCheckoutHref(bad, "")).toBeNull();
    expect(safeCheckoutHref("http://localhost:4000/api/v1/pay/fake-checkout/p1", "")).toBe("http://localhost:4000/api/v1/pay/fake-checkout/p1");
    expect(safeCheckoutHref("https://evil.example/c", "accept.psp.example, *.kiorex.example")).toBeNull();
    expect(safeCheckoutHref("https://pay.kiorex.example/c", "accept.psp.example, *.kiorex.example")).toBe("https://pay.kiorex.example/c");
  });
});
