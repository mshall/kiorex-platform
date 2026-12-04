import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "@/test/mocks/server";
import { renderOps } from "@/test/utils";
import ReviewsPage from "@/pages/ReviewsPage";

// Patient feedback engine (contracts 1.64.0): ops moderation with a reason for every decision; questions per provider type.
const kase = { id: "mc_1", kind: "FILTER", reason: "PROFANITY", matches: { categories: ["PROFANITY"], stripped: [] }, status: "OPEN", resolution: null, note: null, createdAt: new Date().toISOString(),
  review: { id: "rv_1", providerType: "CLINIC_DOCTOR", providerRef: "lst_1", overall: 1, tags: [], comment: "The doctor is a f*cking joke", commentState: "PENDING_MODERATION", status: "PENDING_MODERATION", reportCount: 0, createdAt: new Date().toISOString() } };

describe("ops: patient reviews", () => {
  it("queue: a decision needs a reason; edit-mask sends the edited text", async () => {
    let body: unknown;
    server.use(
      http.get("/api/v1/admin/feedback/moderation", () => HttpResponse.json([kase])),
      http.post("/api/v1/admin/feedback/moderation/:id/decide", async ({ request }) => { body = await request.json(); return HttpResponse.json({ ok: true }); }),
    );
    renderOps(<ReviewsPage />);
    const item = await screen.findByTestId("rv-case");
    expect(within(item).getByText("The doctor is a f*cking joke")).toBeInTheDocument();
    await userEvent.click(within(item).getByTestId("rv-mask"));
    const confirm = await screen.findByTestId("rv-confirm");
    expect(confirm).toBeDisabled();
    await userEvent.clear(screen.getByTestId("rv-masked"));
    await userEvent.type(screen.getByTestId("rv-masked"), "The doctor is a (removed) joke");
    await userEvent.type(screen.getByTestId("rv-reason"), "insult removed");
    await userEvent.click(confirm);
    await waitFor(() => expect(body).toEqual({ action: "MASK", reason: "insult removed", maskedText: "The doctor is a (removed) joke" }));
  });
});
