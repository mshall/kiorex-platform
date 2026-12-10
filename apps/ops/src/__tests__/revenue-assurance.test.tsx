import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { http, HttpResponse } from "msw";
import axe from "axe-core";
import { server } from "@/test/mocks/server";
import { renderOps } from "@/test/utils";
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
});
