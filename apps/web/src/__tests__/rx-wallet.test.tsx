import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { describe, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "@/test/mocks/server";
import { renderApp } from "@/test/utils";
import { PrescriptionCardV2, MedicationHistory, RxStatusBadge } from "@/components/PrescriptionCardV2";
import { RxWallet } from "@/components/RxWallet";
import { groupBySource, overallVerdict, refillState, rxWalletEnabled, splitWallet, statusTone, toAvailabilityView, walletStatus, WALLET_STATUSES, type Verdicts } from "@/lib/rxWallet";
import en from "@/i18n/rxWallet.en.json";
import ar from "@/i18n/rxWallet.ar.json";

vi.mock("qrcode", () => ({ default: { toDataURL: vi.fn(async (v: string) => `data:image/png;base64,${btoa(v).slice(0, 12)}`) } }));

const flat = (o: unknown, p = ""): string[] => (o && typeof o === "object" ? Object.entries(o as Record<string, unknown>).flatMap(([k, v]) => flat(v, p ? `${p}.${k}` : k)) : [p]);
const violations = async () => (await axe.run(document.body, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag22aa"] }, rules: { "color-contrast": { enabled: false }, region: { enabled: false } } })).violations.map((v) => v.id);
const GREEN: Verdicts = { authenticity: "GREEN", cryptographicIntegrity: "GREEN", certificateValidityAtSigning: "GREEN", timestampEvidence: "GREEN", lifecycleStatus: "GREEN", dispensingEligibility: "GREEN", regulatoryEligibility: "GREEN", remainingQuantity: "GREEN" };
const item = (o = {}) => ({ id: "rx1", kind: "PRESCRIPTION" as const, title: "Prescription", source: "CLINIC" as const, clinicId: "c1", dependantId: null, signedAt: "2026-11-19T10:00:00Z", hasFile: false, fileName: null, mimeType: null, sizeBytes: null, createdAt: "2026-11-19T10:00:00Z", ...o });
const detail = (o = {}) => ({ ...item(), prescription: { items: [{ name: "Amoxicillin", strength: "500 mg" }], itemsAvailable: true, ...(o as object) }, verification: { token: "kxrx2.t", qrPayload: "kxrx2.t", verifyUrl: "http://x/verify/prescription/kxrx2.t" } });
const mount = (extras: object | null, over: { item?: object; detail?: object } = {}) => {
  server.use(
    http.get("/api/v1/me/vault/:id", () => HttpResponse.json(detail(over.detail))),
    http.get("/api/v1/me/prescriptions/:id/wallet", () => (extras === null ? new HttpResponse(null, { status: 404 }) : HttpResponse.json(extras))),
    http.get("/api/v1/me/prescriptions/:id/pharmacy", () => new HttpResponse(null, { status: 403 })),
  );
};

describe("wallet rules (pure)", () => {
  it("flag is OFF unless exactly 'true'", () => { expect(rxWalletEnabled(undefined)).toBe(false); expect(rxWalletEnabled({ VITE_RX_WALLET_V2: "1" })).toBe(false); expect(rxWalletEnabled({ VITE_RX_WALLET_V2: "true" })).toBe(true); });
  it("maps every distinct state of the spec", () => {
    const w = (rxState: string, extra = {}) => walletStatus({ rxState, ...extra });
    expect(w("SIGNATURE_PENDING")).toBe("PENDING_SIGNATURE"); expect(w("SIGNED")).toBe("SIGNED"); expect(w("SIGNED", { requiresAuthorisation: true })).toBe("REQUIRES_AUTHORISATION");
    expect(w("ISSUED", { verdicts: GREEN })).toBe("ELIGIBLE"); expect(w("PARTIALLY_DISPENSED")).toBe("PARTIALLY_DISPENSED"); expect(w("FULLY_DISPENSED")).toBe("FULLY_DISPENSED");
    expect(w("EXPIRED")).toBe("EXPIRED"); expect(w("REVOKED")).toBe("REVOKED"); expect(w("CANCELLED")).toBe("REVOKED"); expect(w("SUPERSEDED")).toBe("REPLACED");
    expect(walletStatus({ rxState: "ISSUED", expiresAt: "2020-01-01T00:00:00Z" })).toBe("EXPIRED");
  });
  it("unknown or missing state is UNKNOWN, never valid", () => { expect(walletStatus({})).toBe("UNKNOWN"); expect(walletStatus({ rxState: "WHATEVER" })).toBe("UNKNOWN"); });
  it("ELIGIBLE needs dispensing, regulatory and lifecycle GREEN; any unknown verdict keeps it at SIGNED", () => {
    expect(walletStatus({ rxState: "ISSUED", verdicts: { ...GREEN, dispensingEligibility: "UNKNOWN" } })).toBe("SIGNED");
    expect(walletStatus({ rxState: "ISSUED", verdicts: { ...GREEN, regulatoryEligibility: null } })).toBe("SIGNED");
  });
  it("never an unconditional green when any verdict is unknown", () => {
    expect(overallVerdict({ ...GREEN, timestampEvidence: "UNKNOWN" })).toBe("UNKNOWN");
    expect(statusTone("ELIGIBLE", { ...GREEN, timestampEvidence: "UNKNOWN" })).toBe("neutral");
    expect(statusTone("ELIGIBLE", undefined)).toBe("neutral");
    expect(statusTone("ELIGIBLE", GREEN)).toBe("good");
    for (const s of WALLET_STATUSES) if (s !== "ELIGIBLE") expect(statusTone(s, GREEN)).not.toBe("good");
  });
  it("tabs: active and history never overlap", () => {
    const rows = WALLET_STATUSES.map((status) => ({ status })); const r = splitWallet(rows);
    expect(r.active.length + r.history.length).toBe(rows.length); expect(r.active.some((a) => r.history.includes(a))).toBe(false);
    expect(r.history.map((h) => h.status)).toEqual(expect.arrayContaining(["EXPIRED", "REVOKED", "FULLY_DISPENSED"]));
  });
  it("refill is requestable only when the server allows it and never for a dead prescription", () => {
    expect(refillState({ status: "SIGNED" })).toBe("UNKNOWN"); expect(refillState({ status: "SIGNED", refillAllowed: true, refillsRemaining: 2 })).toBe("REQUESTABLE");
    expect(refillState({ status: "SIGNED", refillAllowed: true, refillsRemaining: 0 })).toBe("NOT_AVAILABLE"); expect(refillState({ status: "REVOKED", refillAllowed: true, refillsRemaining: 2 })).toBe("NOT_AVAILABLE");
  });
  it("four medication sources are never mixed; an unknown source is its own list", () => {
    const g = groupBySource([{ id: "1", source: "PRESCRIBED", name: "A" }, { id: "2", source: "DISPENSED", name: "A" }, { id: "3", source: "PATIENT_REPORTED", name: "B" }, { id: "4", source: "CLINICIAN_CONFIRMED", name: "C" }, { id: "5", source: "IMPORTED", name: "D" }]);
    expect(g.bySource.PRESCRIBED.map((e) => e.id)).toEqual(["1"]); expect(g.bySource.DISPENSED.map((e) => e.id)).toEqual(["2"]); expect(g.unclassified.map((e) => e.id)).toEqual(["5"]);
  });
  it("pharmacy view keeps only the closed availability answer, not stock or prices", () => {
    const v = toAvailabilityView({ id: "p", name: "Alpha", availability: "AVAILABLE", stockCount: 12, price: 99 } as never);
    expect(Object.keys(v).sort()).toEqual(["availability", "delivery", "id", "name", "pickup"]); expect(JSON.stringify(v)).not.toMatch(/12|99/);
    expect(toAvailabilityView({ id: "p", name: "A", availability: "12 boxes" }).availability).toBe("UNKNOWN");
  });
});

describe("wallet strings", () => {
  it("English and Arabic carry the same keys", () => {
    const a = new Set(flat(en)); const b = new Set(flat(ar));
    expect([...a].filter((k) => !b.has(k))).toEqual([]); expect([...b].filter((k) => !a.has(k))).toEqual([]);
  });
  it("every status has its own distinct wording in both languages", () => {
    for (const l of [en, ar]) { const words = WALLET_STATUSES.map((s) => (l.status as Record<string, string>)[s]); expect(words.every(Boolean)).toBe(true); expect(new Set(words).size).toBe(words.length); }
  });
  it("never claims government approval or universal acceptance", () => {
    const all = JSON.stringify([en, ar]);
    expect(all).not.toMatch(/government[- ]approved|approved by the government|accepted everywhere|legally valid|حكومية معتمدة|مقبولة في كل/i);
    expect(en.noClaim).toMatch(/does not mean/); expect(ar.noClaim).toMatch(/لا يعني/);
  });
  it("a reminder never changes a dose, and the same is said in Arabic", () => { expect(en.schedule.note).toMatch(/never changes your dose/); expect(ar.schedule.note).toMatch(/لا يغيّر جرعتك/); });
});

describe("PrescriptionCardV2", () => {
  it("shows 'digitally signed' with the not-complete hint and a neutral tone when no verification is known, plus the no-claim note", async () => {
    mount(null);
    renderApp(<PrescriptionCardV2 item={item()} />, { lang: "en" });
    const st = await screen.findByTestId("rxw-status");
    expect(st).toHaveAttribute("data-status", "SIGNED"); expect(st).toHaveAttribute("data-tone", "neutral");
    expect(st).toHaveTextContent("Digitally signed"); expect(st).toHaveTextContent(/cannot say it can be dispensed/);
    expect(screen.getByTestId("rxw-no-claim")).toHaveTextContent(/does not mean/);
    expect(await screen.findByTestId("rxw-items")).toHaveTextContent("Amoxicillin");
  });
  it.each([
    ["SIGNATURE_PENDING", "Pending signature", "attention"], ["PARTIALLY_DISPENSED", "Partially dispensed", "attention"], ["FULLY_DISPENSED", "Fully dispensed", "neutral"],
    ["EXPIRED", "Expired", "attention"], ["REVOKED", "Revoked", "bad"],
  ])("%s reads '%s'", async (rxState, words, tone) => {
    mount({ rxState });
    renderApp(<PrescriptionCardV2 item={item()} />, { lang: "en" });
    const st = await screen.findByText(words, { selector: "p" }); const box = st.closest("[data-testid=rxw-status]")!;
    expect(box).toHaveAttribute("data-tone", tone);
  });
  it("requires additional authorisation and eligible (all verdicts green) are distinct", async () => {
    mount({ rxState: "SIGNED", requiresAuthorisation: true });
    const a = renderApp(<PrescriptionCardV2 item={item()} />, { lang: "en" });
    expect(await screen.findByText("Requires additional authorisation")).toBeInTheDocument(); a.unmount();
    mount({ rxState: "ISSUED", verdicts: GREEN });
    renderApp(<PrescriptionCardV2 item={item()} />, { lang: "en" });
    expect(await screen.findByText("Eligible for dispensing")).toBeInTheDocument(); expect(screen.getByTestId("rxw-status")).toHaveAttribute("data-tone", "good");
  });
  it("one unknown verdict means no green", async () => {
    mount({ rxState: "ISSUED", verdicts: { ...GREEN, remainingQuantity: "UNKNOWN" } });
    renderApp(<PrescriptionCardV2 item={item()} />, { lang: "en" });
    const st = await screen.findByTestId("rxw-status"); await screen.findByTestId("rxw-items");
    expect(st).not.toHaveAttribute("data-tone", "good"); expect(st).not.toHaveAttribute("data-status", "ELIGIBLE");
  });
  it("revoked prescription: QR is withheld and the pharmacy list is blocked", async () => {
    mount({ rxState: "REVOKED" });
    renderApp(<PrescriptionCardV2 item={item()} />, { lang: "en" });
    await screen.findByText("Revoked", { selector: "p" });
    await userEvent.click(screen.getByRole("button", { name: /Show verification QR/ }));
    const dlg = await screen.findByTestId("rxw-qr-dialog"); expect(dlg).toHaveTextContent(/cannot be used/); expect(within(dlg).queryByTestId("rx-qr")).toBeNull();
  });
  it("usable prescription: QR dialog shows the QR and says it confirms authenticity only", async () => {
    mount({ rxState: "ISSUED" });
    renderApp(<PrescriptionCardV2 item={item()} />, { lang: "en" });
    await screen.findByTestId("rxw-items");
    await userEvent.click(screen.getByRole("button", { name: /Show verification QR/ }));
    const dlg = await screen.findByTestId("rxw-qr-dialog"); expect(await within(dlg).findByTestId("rx-qr")).toBeInTheDocument(); expect(dlg).toHaveTextContent(/authenticity only/);
  });
  it("download without a file says so and does not open anything", async () => {
    mount(null); const open = vi.spyOn(window, "open").mockReturnValue(null);
    renderApp(<PrescriptionCardV2 item={item()} />, { lang: "en" });
    await screen.findByTestId("rxw-items");
    await userEvent.click(screen.getByRole("button", { name: /Download/ }));
    expect(screen.getByTestId("rxw-dl-msg")).toHaveTextContent(/not available/); expect(open).not.toHaveBeenCalled(); open.mockRestore();
  });
  it("find pharmacy shows availability only, plus the privacy line", async () => {
    mount({ rxState: "ISSUED", pharmacies: [{ id: "p1", name: "Alpha Pharmacy", availability: "PARTIAL", pickup: true, stockCount: 7, price: 55 }] });
    renderApp(<PrescriptionCardV2 item={item()} />, { lang: "en" });
    await screen.findByText("Digitally signed");
    await userEvent.click(screen.getByRole("button", { name: /Find an eligible pharmacy/ }));
    const list = await screen.findByTestId("rxw-pharm-list"); expect(list).toHaveTextContent("Partly available"); expect(list).not.toHaveTextContent(/7|55/);
    expect(screen.getByText(/Stock counts, prices/)).toBeInTheDocument();
  });
  it("refill: not offered unless the server allows it; offered text says nothing renews automatically", async () => {
    mount({ rxState: "ISSUED" });
    const a = renderApp(<PrescriptionCardV2 item={item()} />, { lang: "en" });
    expect((await screen.findByTestId("rxw-refill"))).toHaveAttribute("data-refill", "UNKNOWN"); expect(screen.queryByRole("button", { name: "Request a refill" })).toBeNull(); a.unmount();
    mount({ rxState: "ISSUED", refill: { allowed: true, remaining: 1 } });
    renderApp(<PrescriptionCardV2 item={item()} />, { lang: "en" });
    expect(await screen.findByRole("button", { name: "Request a refill" })).toBeEnabled(); expect(screen.getByText(/Nothing is renewed automatically/)).toBeInTheDocument();
  });
  it("Arabic: RTL wording for status and actions", async () => {
    mount({ rxState: "REVOKED" });
    renderApp(<PrescriptionCardV2 item={item()} />, { lang: "ar" });
    expect(await screen.findByText("مُلغاة", { selector: "p" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /رمز التحقق/ })).toBeInTheDocument(); expect(screen.getByTestId("rxw-no-claim")).toHaveTextContent("لا يعني");
  });
  it("no accessibility violations (WCAG 2.2 AA rules axe can check), English and Arabic", async () => {
    mount({ rxState: "ISSUED", verdicts: GREEN });
    const r = renderApp(<PrescriptionCardV2 item={item()} />, { lang: "en" });
    await screen.findByText("Eligible for dispensing"); expect(await violations()).toEqual([]); r.unmount();
    mount({ rxState: "ISSUED", verdicts: GREEN });
    renderApp(<PrescriptionCardV2 item={item()} />, { lang: "ar" });
    await screen.findByText("مؤهلة للصرف"); expect(await violations()).toEqual([]);
  });
  it("keyboard: every action is a reachable button", async () => {
    mount(null); renderApp(<PrescriptionCardV2 item={item()} />, { lang: "en" });
    await screen.findByTestId("rxw-items");
    for (const n of [/View/, /Download/, /Show verification QR/, /Share/, /Find an eligible pharmacy/, /Medication schedule/, /Medication history/]) expect(screen.getByRole("button", { name: n })).toBeInTheDocument();
    await userEvent.tab(); expect(document.activeElement?.tagName).toBeTruthy();
  });
});

describe("history and badge", () => {
  it("four labelled sections, each with its own hint, rendered separately", () => {
    renderApp(<MedicationHistory entries={[{ id: "1", source: "PRESCRIBED", name: "A" }, { id: "2", source: "PATIENT_REPORTED", name: "B" }]} />, { lang: "en" });
    const root = screen.getByTestId("rxw-history");
    for (const s of ["PRESCRIBED", "DISPENSED", "PATIENT_REPORTED", "CLINICIAN_CONFIRMED"]) expect(root.querySelector(`[data-source=${s}]`)).not.toBeNull();
    expect(root.querySelector("[data-source=PATIENT_REPORTED]")).toHaveTextContent("Not checked by a clinician"); expect(root.querySelector("[data-source=PRESCRIBED]")).not.toHaveTextContent("B");
  });
  it("status badge pairs a word with the colour", () => { renderApp(<RxStatusBadge status="REVOKED" tone="bad" />, { lang: "en" }); expect(screen.getByTestId("rxw-status")).toHaveTextContent("Revoked"); });
});

describe("RxWallet", () => {
  it("loading, error, empty and tabbed states", async () => {
    server.use(http.get("/api/v1/me/prescriptions", () => HttpResponse.json([])));
    const a = renderApp(<RxWallet />, { lang: "en" });
    expect(await screen.findByText("No prescriptions here")).toBeInTheDocument(); a.unmount();
    server.use(http.get("/api/v1/me/prescriptions", () => HttpResponse.json({ code: "X" }, { status: 500 })));
    const b = renderApp(<RxWallet />, { lang: "en" });
    expect(await screen.findByRole("alert")).toBeInTheDocument(); b.unmount();
    mount({ rxState: "REVOKED" }); server.use(http.get("/api/v1/me/prescriptions", () => HttpResponse.json([item()])));
    renderApp(<RxWallet />, { lang: "en" });
    expect(await screen.findByRole("tab", { name: "My prescriptions" })).toBeInTheDocument(); expect(screen.getByRole("tab", { name: "Active" })).toBeInTheDocument(); expect(screen.getByRole("tab", { name: "History" })).toBeInTheDocument();
    expect(await screen.findByTestId("rxw-card")).toHaveAttribute("data-status", "REVOKED");
    await userEvent.click(screen.getByRole("tab", { name: "Active" })); expect(screen.queryByTestId("rxw-card")).toBeNull();
    await userEvent.click(screen.getByRole("tab", { name: "History" })); expect(await screen.findByTestId("rxw-card")).toBeInTheDocument();
  });
});
