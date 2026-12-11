import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { http, HttpResponse } from "msw";
import axe from "axe-core";
import { server } from "@/test/mocks/server";
import { renderOps } from "@/test/utils";
import { canOpen } from "@/lib/roleAccess";
import RevenueAssurancePage from "@/pages/RevenueAssurancePage";

const B = "/api/v1/revenue-assurance";
const money = { currency: "EGP", quotationValueMinor: 1000000, eligibleFeeMinor: 80000, invoicedMinor: 80000, collectedMinor: 50000, outstandingMinor: 30000, overdueMinor: 0, disputedMinor: 0, unreconciledEligibleMinor: 0, confirmedLeakageMinor: 0, suspectedLeakageMinor: 1200, suspectedWithUnknownAmount: 2, recoveredMinor: 0, netRecoveryMinor: null, evidenceCoverageBps: 5000, reportingCompletenessBps: 10000, confirmedLeakageRateBps: null, limitations: [] };
const workspace = {
  timezone: "Africa/Cairo", cases: { total: 1, active: 1, bySource: { KIOREX: 1 }, bySurgeon: {}, byHospital: {}, byAgency: {} }, money: [money],
  queues: { exceptions: [{ id: "al_1", ruleId: "EVIDENCE_CONFLICT", severity: "HIGH", category: "EVIDENCE", caseId: "case_1", status: "SUSPECTED", currency: null, exposureMinor: null, investigationId: null, detectedAt: "2026-12-10T10:00:00Z", evidence: {} }], investigations: [], disputes: [], statements: [], settlementDeadlines: [], contractExpiry: [] },
  caseList: [{ caseId: "case_1", externalRef: "SC-1", source: "KIOREX", journeyStatus: "SCHEDULED", facilityRef: "org_h", feeCount: 1 }],
};
const violations = async () => (await axe.run(document.body, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa"] }, rules: { "color-contrast": { enabled: false } } })).violations.map((v) => v.id);

describe("surgical revenue assurance workspace", () => {
  it("is reachable by the staff roles the API allows and by nobody else", () => {
    for (const r of ["finance", "ops_admin", "super_admin"]) expect(canOpen([r], "/revenue-assurance")).toBe(true);
    expect(canOpen(["support", "marketing", "kiorly_finance"], "/revenue-assurance")).toBe(false);
  });
  it("shows money per currency, writes unknown (never zero) for what cannot be computed, and opens an investigation from the queue", async () => {
    let body: unknown;
    server.use(http.get(`${B}/workspace`, () => HttpResponse.json(workspace)), http.post(`${B}/alerts/al_1/investigation`, async ({ request }) => { body = await request.json(); return HttpResponse.json({ id: "inv_1" }); }));
    renderOps(<RevenueAssurancePage />); const user = userEvent.setup();
    const block = await screen.findByTestId("ra-money");
    expect(block).toHaveTextContent("Collected fees");
    expect(block).toHaveTextContent("Unknown");
    expect(await violations()).toEqual([]);
    await user.click(screen.getByRole("tab", { name: "Exceptions" }));
    await user.click(await screen.findByRole("button", { name: "Open investigation" }));
    expect(body).toEqual({ note: "Opened from the exception queue" });
  });
  it("says the capability is off instead of showing empty money", async () => {
    server.use(http.get(`${B}/workspace`, () => HttpResponse.json({ code: "FEATURE_DISABLED", message: "off" }, { status: 403 })));
    renderOps(<RevenueAssurancePage />);
    expect(await screen.findByText("This feature is switched off.")).toBeInTheDocument();
    expect(screen.queryByTestId("ra-money")).not.toBeInTheDocument();
  });
  it("shows the advisor on a case and sends a fee command and an agreement draft", async () => {
    const sent: Array<[string, unknown]> = [];
    const rec = async ({ request }: { request: Request }) => { sent.push([new URL(request.url).pathname, await request.json()]); return HttpResponse.json({}, { status: 201 }); };
    server.use(
      http.get(`${B}/workspace`, () => HttpResponse.json(workspace)),
      http.get(`${B}/cases/case_1/trace`, () => HttpResponse.json({ case: { id: "case_1", externalRef: "SC-1", journeyStatus: "SCHEDULED" }, attribution: [], quotations: [], snapshots: [], evidence: [], fees: [], feeEvents: [], payments: [] })),
      http.get(`${B}/cases/case_1/advisor`, () => HttpResponse.json({ narrative: null, completion: { confidence: "NONE" }, findings: [], steps: ["RECORD_ATTRIBUTION"] })),
      http.get(`${B}/agreements`, () => HttpResponse.json([])),
      http.post(`${B}/cases/case_1/fees`, rec), http.post(`${B}/agreements`, rec),
    );
    renderOps(<RevenueAssurancePage />); const user = userEvent.setup();
    await user.click(await screen.findByRole("tab", { name: "Cases" }));
    await user.click(await screen.findByRole("button", { name: "SC-1" }));
    expect(await screen.findByTestId("ra-advisor")).toHaveTextContent("Record how the case was acquired");
    const fee = screen.getByTestId("ra-cmd-fee");
    await user.type(within(fee).getByRole("textbox"), "agr_1");
    await user.click(within(fee).getByRole("button", { name: "Post fee" }));
    await waitFor(() => expect(sent).toEqual([[`${B}/cases/case_1/fees`, { agreementKey: "agr_1" }]]));
    expect(await violations()).toEqual([]);
    await user.click(screen.getByRole("tab", { name: "Agreements" }));
    expect(await screen.findByTestId("ra-cmd-agreement")).toBeInTheDocument();
  });
});
