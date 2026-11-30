import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { http, HttpResponse } from "msw";
import RxRelayPage from "@/pages/RxRelayPage";
import { server } from "@/test/mocks/server";
import { renderOps } from "@/test/utils";
import { canOpen } from "@/lib/roleAccess";

const row = (o: Record<string, unknown>) => ({ id: "r1", seq: 1, eventId: "ev1", type: "PrescriptionIssued", clinicId: "cl_1", encounterId: "enc_1", prescriptionId: "enc_1", version: 1, registrationId: null, registrationName: null, status: "PARKED", reason: "NO_PHARMACY_BOUND", attempts: 0, nextAttemptAt: null, lastError: null, lastHttpStatus: null, outcome: null, occurredAt: "2026-11-30T10:00:00Z", receivedAt: "2026-11-30T10:00:00Z", sentAt: null, deadAt: null, ...o });
const stats = { parked: 1, pending: 0, failed: 0, dead: 1, sent: 4, lagMs: 5000, lagAlert: false, attention: true };
const items = [row({}), row({ id: "r2", seq: 2, eventId: "ev2", encounterId: "enc_2", status: "DEAD", reason: "ATTEMPTS_EXHAUSTED_OR_REFUSED", registrationId: "reg_1", registrationName: "Alpha Pharmacy", attempts: 8, lastError: "HTTP_403:STANDALONE_MODE" }), row({ id: "r3", seq: 3, eventId: "ev3", encounterId: "enc_3", status: "SENT", registrationId: "reg_1", registrationName: "Alpha Pharmacy", reason: null, attempts: 1 })];
const retention = { dryRun: true, policy: { choiceKeepDays: 14, years: 10, hardDelete: false, yearsRaisedToFloor: false }, payloadsDropped: 0, rowsDeleted: 0, wouldDropPayloads: 2, wouldDeleteRows: 0 };
const metrics = { windowHours: 24, window: { received: 12, routed: 10, parked: 2, delivered: 9, failedOrDead: 1, deliveryRate: 0.9 }, deliveryLag: { count: 9, p50Ms: 600, p95Ms: 2400, maxMs: 3000 }, retrying: 1, oldestParkedAgeMs: 90_000_000, oldestPendingAgeMs: null, perPharmacy: [], alerts: { lag: false, dead: true, parkedStale: true } };
const mount = (lang: "en" | "ar" = "en") => renderOps(<Routes><Route path="/rx-relay" element={<RxRelayPage />} /></Routes>, { route: "/rx-relay", lang });
function api(calls: { url: string; body: unknown }[] = []) {
  server.use(
    http.get("/api/v1/admin/rx-relay", ({ request }) => { const st = new URL(request.url).searchParams.get("status"); return HttpResponse.json({ stats, items: st ? items.filter((i) => i.status === st) : items }); }),
    http.get("/api/v1/admin/rx-relay/pharmacies", () => HttpResponse.json([{ id: "reg_1", name: "Alpha Pharmacy" }, { id: "reg_2", name: "Beta Pharmacy" }])),
    http.get("/api/v1/admin/rx-relay/retention", () => HttpResponse.json(retention)),
    http.get("/api/v1/admin/rx-relay/metrics", () => HttpResponse.json(metrics)),
    http.post("/api/v1/admin/rx-relay/*", async ({ request }) => { calls.push({ url: new URL(request.url).pathname, body: await request.json() }); return HttpResponse.json({ ok: true, bound: true, released: 1, payloadsDropped: 2 }); }),
  );
}

describe("eRx relay ops screen", () => {
  it("shows the relay metrics strip (aggregates only) with the alert reasons, in English and Arabic", async () => {
    api(); mount();
    const m = await screen.findByTestId("rx-relay-metrics");
    expect(within(m).getByText("Delivery rate")).toBeInTheDocument();
    expect(within(m).getByText("90%")).toBeInTheDocument();
    expect(within(m).getByText("2 s")).toBeInTheDocument();
    expect(screen.getByTestId("rx-relay-metric-alerts").textContent).toMatch(/gave up/);
    expect(m.textContent).not.toMatch(/enc_|cl_1|rsc_/);
  });
  it("metrics strip in Arabic", async () => {
    api(); mount("ar");
    const m = await screen.findByTestId("rx-relay-metrics");
    expect(within(m).getByText("نسبة التسليم")).toBeInTheDocument();
  });

  it("shows the totals and, by default, only the rows that need a person; no medicine, patient or payload exists on the screen", async () => {
    api(); mount();
    await waitFor(() => expect(screen.getAllByTestId("rx-relay-row")).toHaveLength(2));
    expect(screen.getAllByTestId("rx-relay-row").map((r) => r.getAttribute("data-status")).sort()).toEqual(["DEAD", "PARKED"]);
    expect(screen.getByTestId("rx-relay-attention")).toBeInTheDocument();
    expect(within(screen.getByTestId("rx-relay-stats")).getByText("Waiting for a pharmacy")).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/amoxicillin|rsc_|Dr /i);
    await userEvent.click(screen.getByTestId("rx-filter-SENT"));
    await waitFor(() => expect(screen.getAllByTestId("rx-relay-row").map((r) => r.getAttribute("data-status"))).toEqual(["SENT"]));
    expect(within(screen.getAllByTestId("rx-relay-row")[0]!).queryByRole("button")).toBeNull(); // a delivered row offers no action
  });

  it("bind needs a pharmacy, an explicit confirmation and a note, then calls the API with all three", async () => {
    const calls: { url: string; body: unknown }[] = []; api(calls); mount();
    await waitFor(() => screen.getByTestId("rx-bind-r1"));
    await userEvent.click(screen.getByTestId("rx-bind-r1"));
    const go = screen.getByTestId("rx-action-confirm");
    expect(go).toBeDisabled();
    await userEvent.selectOptions(await screen.findByTestId("rx-bind-pharmacy"), "reg_2");
    expect(go).toBeDisabled();
    await userEvent.click(screen.getByTestId("rx-bind-confirm"));
    expect(screen.getByText(/I confirm this prescription is sent to Beta Pharmacy/)).toBeInTheDocument();
    expect(go).toBeDisabled(); // still no note
    await userEvent.type(screen.getByTestId("rx-note"), "Patient called the call centre");
    expect(go).toBeEnabled();
    await userEvent.click(go);
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]).toEqual({ url: "/api/v1/admin/rx-relay/bind", body: { clinicId: "cl_1", encounterId: "enc_1", registrationId: "reg_2", note: "Patient called the call centre" } });
  });

  it("dismiss needs a note; replay does not; both ask first", async () => {
    const calls: { url: string; body: unknown }[] = []; api(calls); mount();
    await waitFor(() => screen.getByTestId("rx-dismiss-r2"));
    await userEvent.click(screen.getByTestId("rx-dismiss-r2"));
    expect(screen.getByTestId("rx-action-confirm")).toBeDisabled();
    await userEvent.type(screen.getByTestId("rx-note"), "dup");
    await userEvent.click(screen.getByTestId("rx-action-confirm"));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]).toEqual({ url: "/api/v1/admin/rx-relay/r2/dismiss", body: { note: "dup" } });
    await userEvent.click(await screen.findByTestId("rx-replay-r2"));
    expect(screen.getByTestId("rx-action-confirm")).toBeEnabled();
    await userEvent.click(screen.getByTestId("rx-action-confirm"));
    await waitFor(() => expect(calls).toHaveLength(2));
    expect(calls[1]).toEqual({ url: "/api/v1/admin/rx-relay/r2/replay", body: {} });
  });

  it("shows the retention policy (10 year minimum, deletion off by default) and runs the sweep on request", async () => {
    const calls: { url: string; body: unknown }[] = []; api(calls); mount();
    await waitFor(() => expect(screen.getByTestId("rx-ret-due")).toHaveTextContent("2"));
    expect(screen.getByTestId("rx-retention")).toHaveTextContent("10 years");
    expect(screen.getByTestId("rx-ret-harddelete")).toHaveTextContent("Off: keep");
    await userEvent.click(screen.getByTestId("rx-ret-run"));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]).toEqual({ url: "/api/v1/admin/rx-relay/retention/run", body: { dryRun: false } });
  });

  it("renders in Arabic (RTL strings) with the same actions", async () => {
    api(); mount("ar");
    await waitFor(() => expect(screen.getAllByTestId("rx-relay-row")).toHaveLength(2));
    expect(screen.getByTestId("rx-relay-page").textContent).toMatch(/ترحيل الوصفات/);
    expect(screen.getByTestId("rx-bind-r1").textContent).toMatch(/إرسال إلى صيدلية/);
    await userEvent.click(screen.getByTestId("rx-bind-r1"));
    expect(screen.getByTestId("rx-action-dialog").textContent).toMatch(/قرار تشغيلي/);
  });

  it("role gate: only ops_admin and super_admin may open it (finance, growth and the Kiorly roles may not)", () => {
    expect(canOpen(["ops_admin"], "/rx-relay")).toBe(true);
    expect(canOpen(["super_admin"], "/rx-relay")).toBe(true);
    for (const r of ["finance", "growth_admin", "kiorly_admin", "kiorly_ops"]) expect(canOpen([r], "/rx-relay")).toBe(false);
  });
});
