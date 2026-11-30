import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { describe, expect, it } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "@/test/mocks/server";
import { renderApp } from "@/test/utils";
import { RxPharmacyChoice } from "@/components/RxPharmacyChoice";
import en from "@/i18n/rxChoice.en.json";
import ar from "@/i18n/rxChoice.ar.json";

const URL_ = "/api/v1/me/prescriptions/kx_rec_1/pharmacy";
const flat = (o: unknown, p = ""): string[] => (o && typeof o === "object" ? Object.entries(o as Record<string, unknown>).flatMap(([k, v]) => flat(v, p ? `${p}.${k}` : k)) : [p]);
const violations = async () => (await axe.run(document.body, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa"] }, rules: { "color-contrast": { enabled: false }, region: { enabled: false } } })).violations.map((v) => v.id);
const view = (o: Record<string, unknown> = {}) => ({
  prescription: { recordId: "kx_rec_1", state: "ACTIVE" },
  eligible: [{ id: "br_a", partnerId: "reg_a", name: "Alpha Pharmacy", pickup: true, deliveryEnabled: false }, { id: "br_z", partnerId: "reg_z", name: "Zeta Pharmacy", pickup: true, deliveryEnabled: true }],
  eligibleUnavailable: false, chosen: null, canChange: true, changeBlocked: null, withdrawnPartnerIds: [],
  dataShared: ["MEDICINES_AND_DOSES", "PRESCRIBER_AND_CLINIC", "PATIENT_REFERENCE", "CONSENT_PROOF"], ...o,
});

describe("eRx pharmacy choice strings", () => {
  it("English and Arabic carry the same keys, and no string mentions commission, ranking or price", () => {
    const a = new Set(flat(en)); const b = new Set(flat(ar));
    expect([...a].filter((k) => !b.has(k))).toEqual([]); expect([...b].filter((k) => !a.has(k))).toEqual([]);
    expect(JSON.stringify([en, ar])).not.toMatch(/commission|rank|sponsor|عمولة|ترتيب الأفضل|مموّل/i);
  });
});

describe("RxPharmacyChoice", () => {
  it("lists connected pharmacies alphabetically with the 'no payment affects the order' note; choosing opens a confirmation that lists exactly what is shared; confirming sends the choice with the acknowledgement", async () => {
    let put: unknown = null; let chosen = false;
    server.use(
      http.get(URL_, () => HttpResponse.json(chosen ? view({ chosen: { partnerId: "reg_z", pharmacyId: "br_z", name: "Zeta Pharmacy", chosenAt: "2026-11-30T10:00:00Z", handoff: "NOT_SENT_BY_CLINIC" } }) : view())),
      http.put(URL_, async ({ request }) => { put = await request.json(); chosen = true; return HttpResponse.json({ changed: true, unchanged: false, previousNotified: false, released: 0 }); }),
    );
    renderApp(<RxPharmacyChoice recordId="kx_rec_1" />, { lang: "en" });
    const opts = await screen.findAllByTestId("rxc-option");
    expect(opts.map((o) => o.textContent)).toEqual([expect.stringContaining("Alpha Pharmacy"), expect.stringContaining("Zeta Pharmacy")]);
    expect(screen.getByText(/never depends on any payment/)).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/commission|rank/i);
    const choose = screen.getByTestId("rxc-choose"); expect(choose).toBeDisabled();
    await userEvent.click(within(opts[1]!).getByRole("radio")); expect(choose).toBeEnabled();
    await userEvent.click(choose);
    const dlg = await screen.findByTestId("rxc-confirm-dialog");
    expect(within(dlg).getByRole("heading")).toHaveTextContent("Send this prescription to Zeta Pharmacy?");
    expect(within(dlg).getAllByRole("listitem").map((li) => li.getAttribute("data-share"))).toEqual(["MEDICINES_AND_DOSES", "PRESCRIBER_AND_CLINIC", "PATIENT_REFERENCE", "CONSENT_PROOF"]);
    expect(within(dlg).getByText(/no payment details/)).toBeInTheDocument();
    expect(put).toBeNull(); // nothing is sent before the confirmation
    await userEvent.click(screen.getByTestId("rxc-confirm"));
    await waitFor(() => expect(put).toEqual({ partnerId: "reg_z", pharmacyId: "br_z", acknowledgedShare: true }));
    const cur = await screen.findByTestId("rxc-current");
    expect(cur).toHaveTextContent("Your prescription is with Zeta Pharmacy."); expect(cur).toHaveAttribute("data-handoff", "NOT_SENT_BY_CLINIC");
    expect(await violations()).toEqual([]);
  });

  it("changing the pharmacy says the previous one is told it is cancelled; a dispensed prescription locks the choice with a clear reason", async () => {
    server.use(http.get(URL_, () => HttpResponse.json(view({ chosen: { partnerId: "reg_a", pharmacyId: "br_a", name: "Alpha Pharmacy", chosenAt: "2026-11-30T10:00:00Z", handoff: "DELIVERED" } }))));
    const { unmount } = renderApp(<RxPharmacyChoice recordId="kx_rec_1" />, { lang: "en" });
    expect(await screen.findByTestId("rxc-status")).toHaveTextContent("Delivered to the pharmacy.");
    const opts = screen.getAllByTestId("rxc-option");
    expect(within(opts[0]!).getByRole("radio")).toBeDisabled(); // the current one
    await userEvent.click(within(opts[1]!).getByRole("radio"));
    await userEvent.click(screen.getByTestId("rxc-choose")); expect(screen.getByTestId("rxc-choose")).toHaveTextContent("Change pharmacy");
    expect(await screen.findByTestId("rxc-change-note")).toHaveTextContent("Alpha Pharmacy will be told this prescription is cancelled there");
    unmount();
    server.use(http.get(URL_, () => HttpResponse.json(view({ canChange: false, changeBlocked: "RX_ALREADY_DISPENSED", chosen: { partnerId: "reg_a", pharmacyId: "br_a", name: "Alpha Pharmacy", chosenAt: "2026-11-30T10:00:00Z", handoff: "DELIVERED" } }))));
    renderApp(<RxPharmacyChoice recordId="kx_rec_1" />, { lang: "en" });
    expect(await screen.findByTestId("rxc-blocked")).toHaveTextContent("already dispensed");
    for (const o of screen.getAllByTestId("rxc-option")) expect(within(o).getByRole("radio")).toBeDisabled();
    expect(screen.getByTestId("rxc-choose")).toBeDisabled();
  });

  it("a refusal from the server is shown calmly in the dialog and nothing is claimed as sent", async () => {
    server.use(http.get(URL_, () => HttpResponse.json(view())), http.put(URL_, () => HttpResponse.json({ code: "PHARMACY_STATE_UNKNOWN", message: "x" }, { status: 503 })));
    renderApp(<RxPharmacyChoice recordId="kx_rec_1" />, { lang: "en" });
    await userEvent.click(within((await screen.findAllByTestId("rxc-option"))[0]!).getByRole("radio"));
    await userEvent.click(screen.getByTestId("rxc-choose")); await userEvent.click(await screen.findByTestId("rxc-confirm"));
    expect(await screen.findByTestId("rxc-error")).toHaveTextContent("Nothing changed");
    expect(screen.queryByTestId("rxc-current")).toBeNull();
  });

  it("renders in Arabic with the full list of what is shared", async () => {
    server.use(http.get(URL_, () => HttpResponse.json(view())));
    renderApp(<RxPharmacyChoice recordId="kx_rec_1" />, { lang: "ar" });
    expect(await screen.findByTestId("rxc-section")).toHaveTextContent("إرسال إلى صيدلية");
    await userEvent.click(within(screen.getAllByTestId("rxc-option")[0]!).getByRole("radio"));
    await userEvent.click(screen.getByTestId("rxc-choose"));
    expect(await screen.findByTestId("rxc-share-list")).toHaveTextContent("إثبات موافقتك على المشاركة");
  });

  it("is absent when the vertical is closed (API 403), the Rx is withdrawn shows why, and unavailable pharmacies say so", async () => {
    server.use(http.get(URL_, () => HttpResponse.json({ code: "FEATURE_DISABLED" }, { status: 403 })));
    const a = renderApp(<RxPharmacyChoice recordId="kx_rec_1" />, { lang: "en" });
    await waitFor(() => expect(a.container.querySelector("[data-testid=rxc-section]")).toBeNull()); a.unmount();
    server.use(http.get(URL_, () => HttpResponse.json(view({ prescription: { recordId: "kx_rec_1", state: "CANCELLED" } }))));
    const b = renderApp(<RxPharmacyChoice recordId="kx_rec_1" />, { lang: "en" });
    expect(await screen.findByTestId("rxc-withdrawn")).toHaveTextContent("cancelled"); b.unmount();
    server.use(http.get(URL_, () => HttpResponse.json(view({ eligible: [], eligibleUnavailable: true }))));
    renderApp(<RxPharmacyChoice recordId="kx_rec_1" />, { lang: "en" });
    expect(await screen.findByTestId("rxc-unavailable")).toBeInTheDocument();
  });
});
