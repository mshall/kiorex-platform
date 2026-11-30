import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "@/test/mocks/server";
import { renderOps } from "@/test/utils";
import ChannelConfigPage from "@/pages/ChannelConfigPage";
import i18nJson from "@/i18n/channelConfig.json";

const B = "/api/v1/admin/channels";
const flat = (o: unknown, p = ""): string[] => (o && typeof o === "object" ? Object.entries(o as Record<string, unknown>).flatMap(([k, v]) => flat(v, p ? `${p}.${k}` : k)) : [p]);
const row = (o: Record<string, unknown> = {}) => ({ channel: "payments", configured: true, mode: "sandbox", configuredProvider: "stripe", providers: ["paymob", "stripe"], runtimeMode: "real", runtimeProblems: [], testMode: { on: false, allowlistSize: 0 }, secrets: { secretKey: "SET", webhookSecret: "MISSING" }, configProblems: [], deadLetter: {},
  checklist: [{ id: "config-valid", phase: "config", title: "The environment document validates", owner: "engineer", evidence: "green", state: "PASS" }, { id: "secrets-resolve", phase: "config", title: "Every secret reference resolves", owner: "engineer", evidence: "SET", state: "FAIL" }], ...o });
const overview = (rows = [row()], extra: Record<string, unknown> = {}) => ({ environment: "staging", documentLoaded: true, problems: [], warnings: [], channels: rows, ...extra });
const base = () => [http.get(`${B}/catalogue`, () => HttpResponse.json([{ channel: "payments", providers: [{ id: "stripe", label: "Stripe (test mode)", modes: ["simulated", "sandbox"], needsHuman: ["NH-PSP"], note: null, founderValues: [{ key: "secretKey", kind: "secret-reference", required: "required", needed: "Stripe test secret key", secretPurpose: "stripe-secret-key" }] }] }])), http.get(`${B}/dead-letters/list`, () => HttpResponse.json([]))];

describe("channel configuration i18n", () => { it("English and Arabic carry the same keys", () => { expect(flat(i18nJson.en).sort()).toEqual(flat(i18nJson.ar).sort()); }); });

describe("Channel configuration page (CHANNEL-CFG)", () => {
  it("shows mode, provider, secret presence as SET / MISSING (never a value) and the live-evaluated checklist", async () => {
    server.use(...base(), http.get(B, () => HttpResponse.json(overview())));
    renderOps(<ChannelConfigPage />, { route: "/channels-config" });
    await userEvent.click(await screen.findByTestId("chcfg-payments"));
    expect(await screen.findByTestId("chcfg-secrets")).toHaveTextContent("secretKey: SET"); expect(screen.getByTestId("chcfg-secrets")).toHaveTextContent("webhookSecret: MISSING");
    expect(screen.getByTestId("chcfg-checklist")).toHaveTextContent("Every secret reference resolves"); expect(screen.getByTestId("chcfg-founder")).toHaveTextContent("Stripe test secret key");
    expect(screen.getByTestId("chcfg-env")).toHaveTextContent("staging"); expect(document.body.textContent).not.toMatch(/sk_test_|sk_live_|whsec_/);
  });
  it("says so when no per-environment document is loaded, and lists config problems by path", async () => {
    server.use(...base(), http.get(B, () => HttpResponse.json(overview([row({ configured: false, mode: "simulated", configuredProvider: null })], { documentLoaded: false, problems: ["channels.payments.mode: live is only allowed in prod"] }))));
    renderOps(<ChannelConfigPage />, { route: "/channels-config" });
    expect(await screen.findByTestId("chcfg-nodoc")).toBeInTheDocument(); expect(screen.getByTestId("chcfg-problems")).toHaveTextContent("live is only allowed in prod");
  });
  it("runs the payments safe test without a recipient and shows the result", async () => {
    let body: unknown = "unset";
    server.use(...base(), http.get(B, () => HttpResponse.json(overview())), http.post(`${B}/payments/test`, async ({ request }) => { body = await request.json(); return HttpResponse.json({ channel: "payments", kind: "signature-self-test", ok: true, vendorCalled: false }); }));
    renderOps(<ChannelConfigPage />, { route: "/channels-config" });
    await userEvent.click(await screen.findByTestId("chcfg-payments")); await userEvent.click(await screen.findByTestId("chcfg-test"));
    await waitFor(() => expect(screen.getByTestId("chcfg-result")).toHaveTextContent("signature-self-test")); expect(body).toEqual({}); expect(screen.getByTestId("chcfg-result")).toHaveTextContent('"vendorCalled": false');
  });
  it("lists dead letters with requeue and discard", async () => {
    let decided: unknown = null;
    server.use(http.get(B, () => HttpResponse.json(overview())), http.get(`${B}/catalogue`, () => HttpResponse.json([])), http.get(`${B}/dead-letters/list`, () => HttpResponse.json([{ id: "dl1", messageId: "m1", channel: "SMS", status: "DEAD", attempts: 5, lastError: "PROVIDER_TIMEOUT", nextAttemptAt: null, deadReason: "ATTEMPTS_EXHAUSTED" }])), http.post(`${B}/dead-letters/dl1`, async ({ request }) => { decided = await request.json(); return HttpResponse.json({}); }));
    renderOps(<ChannelConfigPage />, { route: "/channels-config" });
    await userEvent.click(await screen.findByTestId("dl-requeue-dl1")); await waitFor(() => expect(decided).toEqual({ action: "requeue" }));
  });
});
