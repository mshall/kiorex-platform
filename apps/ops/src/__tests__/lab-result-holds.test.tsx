import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { http, HttpResponse } from "msw";
import LabResultHoldsPage from "@/pages/LabResultHoldsPage";
import { server } from "@/test/mocks/server";
import { renderOps } from "@/test/utils";
import { canOpen } from "@/lib/roleAccess";

const hold = (o: Record<string, unknown> = {}) => ({ id: "lrh_1", registrationId: null, labId: "lab_1", orderId: "ord_1", reportId: "rep_2", reportVersion: 1, mergeId: "mrg_lab_pat_old", reasonCode: "ACCOUNT_MISMATCH", status: "HELD", labNotice: "SENT", labNoticeError: null, decidedBy: null, decidedAt: null, note: null, heldAt: "2026-12-03T10:00:00Z", ...o });
function api(calls: { url: string; body: unknown }[] = [], decision: () => Response = () => HttpResponse.json({ ...hold({ status: "DELIVERED" }), placed: "APPLIED" })) {
  server.use(
    http.get("/api/v1/admin/lab/result-holds", ({ request }) => { const st = new URL(request.url).searchParams.get("status"); return HttpResponse.json(st === "HELD" ? [hold(), hold({ id: "lrh_2", reportId: "rep_3", labNotice: "FAILED", mergeId: null })] : [hold({ id: "lrh_9", status: st })]); }),
    http.post("/api/v1/admin/lab/result-holds/:id/decision", async ({ request }) => { calls.push({ url: new URL(request.url).pathname, body: await request.json() }); return decision(); }),
    http.post("/api/v1/admin/lab/result-holds/:id/notify-lab", async ({ request }) => { calls.push({ url: new URL(request.url).pathname, body: await request.json() }); return HttpResponse.json({ labNotice: "SENT" }); }),
  );
}
const mount = (lang: "en" | "ar" = "en") => renderOps(<Routes><Route path="/lab-result-holds" element={<LabResultHoldsPage />} /></Routes>, { route: "/lab-result-holds", lang });

describe("held lab results (G-P1-07, super admin)", () => {
  it("lists held results with ids only; deliver needs a reason and sends the decision; a failed lab notice can be sent again", async () => {
    const calls: { url: string; body: unknown }[] = []; api(calls); mount();
    await waitFor(() => expect(screen.getAllByTestId("lab-hold-row")).toHaveLength(2));
    const [r1, r2] = screen.getAllByTestId("lab-hold-row");
    expect(r1.textContent).toMatch(/ord_1.*rep_2 \(v1\).*mrg_lab_pat_old/); expect(r1.textContent).not.toMatch(/sub_/);
    expect(within(r1).queryByTestId("lab-hold-resend")).toBeNull(); // already told
    await userEvent.click(within(r1).getByTestId("lab-hold-deliver"));
    const confirm = await screen.findByTestId("lab-hold-confirm"); expect(confirm).toBeDisabled();
    await userEvent.type(screen.getByTestId("lab-hold-note"), "Lab confirmed"); await userEvent.click(confirm);
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]).toEqual({ url: "/api/v1/admin/lab/result-holds/lrh_1/decision", body: { decision: "DELIVER", note: "Lab confirmed" } });
    await userEvent.click(within(r2).getByTestId("lab-hold-resend"));
    await waitFor(() => expect(calls.map((c) => c.url)).toContain("/api/v1/admin/lab/result-holds/lrh_2/notify-lab"));
  });
  it("reject sends REJECT; a decision someone already took is explained; decided items have no actions", async () => {
    const calls: { url: string; body: unknown }[] = []; api(calls, () => HttpResponse.json({ code: "HOLD_ALREADY_DECIDED", message: "x" }, { status: 409 })); mount();
    await waitFor(() => expect(screen.getAllByTestId("lab-hold-row")).toHaveLength(2));
    await userEvent.click(within(screen.getAllByTestId("lab-hold-row")[0]).getByTestId("lab-hold-reject"));
    await userEvent.type(await screen.findByTestId("lab-hold-note"), "wrong patient"); await userEvent.click(screen.getByTestId("lab-hold-confirm"));
    expect(await screen.findByText(/already decided/)).toBeInTheDocument();
    expect(calls[0]!.body).toEqual({ decision: "REJECT", note: "wrong patient" });
    await userEvent.click(screen.getByRole("button", { name: "Cancel" })); // the dialog stays open after a refusal; close it
    await userEvent.click(screen.getByTestId("lab-hold-filter-DELIVERED"));
    await waitFor(() => expect(screen.getAllByTestId("lab-hold-row")[0]).toHaveAttribute("data-status", "DELIVERED"));
    expect(within(screen.getAllByTestId("lab-hold-row")[0]).queryByTestId("lab-hold-deliver")).toBeNull();
  });
  it("super admin only, and renders in Arabic", async () => {
    expect(canOpen(["super_admin"], "/lab-result-holds")).toBe(true);
    for (const r of ["ops_admin", "finance", "kiorly_ops"]) expect(canOpen([r], "/lab-result-holds")).toBe(false);
    api(); mount("ar");
    await waitFor(() => expect(screen.getAllByTestId("lab-hold-row")).toHaveLength(2));
    expect(screen.getByTestId("lab-hold-privacy").textContent).toMatch(/معرّفات فقط/);
  });
});
