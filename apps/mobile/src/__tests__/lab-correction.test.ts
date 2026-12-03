import { shareable, sortCurrentFirst, walletLabelKey, walletState } from "@/modules/diagnostics/correction";
import en from "@/i18n/locales/en.json";
import ar from "@/i18n/locales/ar.json";

describe("lab corrections in the wallet", () => {
  it("maps the server state and version to what the patient sees", () => {
    expect(walletState({ verifyStatus: "SUPERSEDED", reportVersion: 1 })).toBe("superseded");
    expect(walletState({ verifyStatus: "VERIFIED", reportVersion: 2 })).toBe("corrected");
    expect(walletState({ verifyStatus: "VERIFIED", reportVersion: 1 })).toBe("verified");
    expect(walletState({ verifyStatus: "VERIFIED", withdrawn: true })).toBe("withdrawn");
    expect(walletState({ verifyStatus: "UNVERIFIED" })).toBe("unverified");
    expect(walletLabelKey("corrected")).toBe("dx.wallet.correction.corrected");
  });
  it("keeps history last and never shares a superseded report", () => {
    const xs = sortCurrentFirst([{ id: "old", verifyStatus: "SUPERSEDED", collectedAt: "2026-12-02" }, { id: "new", verifyStatus: "VERIFIED", collectedAt: "2026-12-01" }]);
    expect(xs.map((x) => x.id)).toEqual(["new", "old"]);
    expect(shareable({ kind: "LAB_STRUCTURED", verifyStatus: "SUPERSEDED" })).toBe(false);
    expect(shareable({ kind: "LAB_STRUCTURED", verifyStatus: "VERIFIED" })).toBe(true);
  });
  it("has EN and AR copy", () => {
    expect(Object.keys((ar as never as { dx: { wallet: { correction: object } } }).dx.wallet.correction).sort()).toEqual(Object.keys((en as never as { dx: { wallet: { correction: object } } }).dx.wallet.correction).sort());
  });
});
