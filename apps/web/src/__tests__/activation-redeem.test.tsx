import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { describe, expect, it } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "@/test/mocks/server";
import { renderApp } from "@/test/utils";
import ActivationRedeem from "@/components/ActivationRedeem";
import en from "@/i18n/locales/en.json";
import ar from "@/i18n/locales/ar.json";

const BASE = "/api/v1/patient-acquisition/activate/:token";
const keys = (o: object, p = ""): string[] => Object.entries(o).flatMap(([k, v]) => (v && typeof v === "object" ? keys(v, `${p}${k}.`) : [`${p}${k}`]));
const ok = { next: "LINK_EXISTING", clinicalAccessGranted: false };

describe("activation redeem", () => {
  it("English and Arabic carry the same acquisition keys", () => {
    expect(keys(ar.acquisition).sort()).toEqual(keys(en.acquisition).sort());
  });

  it("asks for consent first, then lets the person confirm; no consent means no redeem call", async () => {
    let granted = false; let redeemed = 0;
    server.use(
      http.post(`${BASE}/redeem-preview`, () => (granted ? HttpResponse.json(ok) : HttpResponse.json({ code: "CONSENT_REQUIRED", message: "x" }, { status: 403 }))),
      http.put("/api/v1/me/consents/:purpose", ({ params }) => { granted = params.purpose === "MARKETPLACE_PROCESSING"; return HttpResponse.json({ purpose: "MARKETPLACE_PROCESSING", granted: true, version: "1", updatedAt: new Date().toISOString() }); }),
      http.post(`${BASE}/redeem`, () => { redeemed += 1; return HttpResponse.json(ok); }),
    );
    renderApp(<ActivationRedeem token="t1" />, { lang: "en" });
    await userEvent.click(await screen.findByTestId("activation-consent"));
    expect(redeemed).toBe(0);
    await userEvent.click(await screen.findByTestId("activation-confirm"));
    expect(await screen.findByTestId("activation-done")).toHaveTextContent("linked");
    expect(redeemed).toBe(1);
  });

  it("redeems for a chosen family member", async () => {
    const bodies: unknown[] = [];
    server.use(
      http.post(`${BASE}/redeem-preview`, () => HttpResponse.json(ok)),
      http.post(`${BASE}/redeem`, async ({ request }) => { bodies.push(await request.json()); return HttpResponse.json(ok); }),
    );
    renderApp(<ActivationRedeem token="t1" />, { lang: "ar" });
    const who = await screen.findByTestId("activation-who");
    await userEvent.selectOptions(who, "m1");
    await userEvent.click(await screen.findByTestId("activation-confirm"));
    await screen.findByTestId("activation-done");
    expect(bodies).toEqual([{ dependantId: "m1" }]);
  });

  it("shows a plain message for a wrong phone number and offers no confirm button", async () => {
    server.use(http.post(`${BASE}/redeem-preview`, () => HttpResponse.json({ code: "RECIPIENT_MISMATCH", message: "x" }, { status: 403 })));
    renderApp(<ActivationRedeem token="t1" />, { lang: "en" });
    expect(await screen.findByTestId("activation-redeem-error")).toHaveTextContent("different phone number");
    expect(screen.queryByTestId("activation-confirm")).toBeNull();
    const v = await axe.run(document.body, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa"] }, rules: { "color-contrast": { enabled: false }, region: { enabled: false } } });
    expect(v.violations.map((x) => x.id)).toEqual([]);
  });
});
