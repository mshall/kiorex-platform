import { screen, waitFor } from "@testing-library/react";
import { Route, Routes } from "react-router-dom";
import { describe, expect, it } from "vitest";
import LabFacilitiesPage from "@/pages/LabFacilitiesPage";
import { http, HttpResponse } from "msw";
import { server } from "@/test/mocks/server";
import { renderOps } from "@/test/utils";

const rows = [
  { labId: "lab_1", name: "Nile Lab", verification: "VERIFIED", accreditationBody: "Synthetic Body", accreditationValidUntil: "2099-01-01T00:00:00Z", shownAs: "VERIFIED", updatedAt: "2027-01-01T00:00:00Z" },
  { labId: "lab_2", name: "Cairo Lab", verification: "NOT_VERIFIED", accreditationBody: null, accreditationValidUntil: null, shownAs: "NOT_VERIFIED", updatedAt: "2027-01-01T00:00:00Z" },
  { labId: "lab_3", name: "Old Lab", verification: "REVOKED", accreditationBody: "X", accreditationValidUntil: "2000-01-01T00:00:00Z", shownAs: "NOT_VERIFIED", updatedAt: "2027-01-01T00:00:00Z" },
];
const mount = (lang: "en" | "ar" = "en") => renderOps(<Routes><Route path="/lab-facilities" element={<LabFacilitiesPage />} /></Routes>, { route: "/lab-facilities", lang });

describe("lab facilities review queue (read only)", () => {
  it("lists every lab with the state the patient sees; a revoked or unverified lab is shown as not verified; no action buttons exist", async () => {
    server.use(http.get("/api/v1/admin/lab/facility-review", () => HttpResponse.json(rows)));
    mount();
    await waitFor(() => expect(screen.getAllByTestId("lab-fac-row")).toHaveLength(3));
    const r = screen.getAllByTestId("lab-fac-row");
    expect(r[0]).toHaveAttribute("data-verification", "VERIFIED");
    expect(r[1].textContent).toMatch(/Not verified/);
    expect(r[2].textContent).toMatch(/Revoked/);
    expect(screen.getByTestId("lab-fac-readonly").textContent).toMatch(/maker-checker/);
    expect(screen.queryAllByRole("button")).toHaveLength(0);
  });
  it("renders in Arabic", async () => {
    server.use(http.get("/api/v1/admin/lab/facility-review", () => HttpResponse.json(rows)));
    mount("ar");
    await waitFor(() => expect(screen.getAllByTestId("lab-fac-row")).toHaveLength(3));
    expect(screen.getByTestId("lab-fac-readonly").textContent).toMatch(/للقراءة فقط/);
  });
});
