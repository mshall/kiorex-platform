import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { http, HttpResponse } from "msw";
import IdentityGovernancePage from "@/pages/IdentityGovernancePage";
import { server } from "@/test/mocks/server";
import { renderOps } from "@/test/utils";

const queues = {
  domains: [{ entityType: "ORGANIZATION", duplicates: 1, pendingProposals: [{ id: "prop_1", kind: "MERGE" }], unverified: [], suspended: [], suspendedMappings: [] }],
  credentialVerification: [], revokedCredentials: [], accountClaims: [], ownershipDisputes: [{ id: "rel_1", type: "OWNS", status: "UNDER_VERIFICATION", targetKind: "ORGANIZATION" }], membershipDisputes: [], relationshipDisputes: [],
  migrationExceptions: [], patientConflicts: null, locks: { merge: true, migrationApply: true },
};
const mount = (lang: "en" | "ar" = "en") => renderOps(<Routes><Route path="/identity-governance" element={<IdentityGovernancePage />} /></Routes>, { route: "/identity-governance", lang });

describe("identity governance center", () => {
  it("shows the queues and the launch lock, and approves exactly the content that was reviewed", async () => {
    let sent: unknown;
    server.use(
      http.get("/api/v1/identity/governance/queues", () => HttpResponse.json(queues)),
      http.get("/api/v1/identity/governance/proposals/prop_1", () => HttpResponse.json({ id: "prop_1", kind: "MERGE", entityType: "ORGANIZATION", payload: { sourceId: "a", targetId: "b" }, reason: "same entity", evidenceRefs: ["doc:1"], contentHash: "abc123", status: "PENDING", proposedBy: "steward_a" })),
      http.post("/api/v1/identity/governance/proposals/prop_1/approve", async ({ request }) => { sent = await request.json(); return HttpResponse.json({}, { status: 201 }); }),
    );
    mount();
    expect(await screen.findByTestId("idg-locked")).toBeInTheDocument();
    expect(screen.getByTestId("idg-ownership").textContent).toContain("rel_1");
    await userEvent.click(screen.getByRole("button", { name: "Review" }));
    await userEvent.click(await screen.findByRole("button", { name: "Approve" }));
    await waitFor(() => expect(sent).toEqual({ contentHash: "abc123" }));
  });
  it("renders in Arabic", async () => {
    server.use(http.get("/api/v1/identity/governance/queues", () => HttpResponse.json(queues)));
    mount("ar");
    expect(await screen.findByRole("heading", { name: "حوكمة الهوية" })).toBeInTheDocument();
    expect(await screen.findByRole("tab", { name: "الترحيل" })).toBeInTheDocument();
  });
});
