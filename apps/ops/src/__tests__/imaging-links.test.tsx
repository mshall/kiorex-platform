import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { http, HttpResponse } from "msw";
import ImagingLinksPage from "@/pages/ImagingLinksPage";
import { AuthContext } from "@/auth/AuthProvider";
import { configureApi } from "@/api/client";
import i18n from "@/i18n";
import { server } from "@/test/mocks/server";
import { renderOps } from "@/test/utils";
import { canOpen } from "@/lib/roleAccess";

const regs = [{ id: "reg_rad_1", name: "Nile Radiology", active: true, baseUrl: "https://rad.example.test" }, { id: "reg_rad_2", name: "Old Radiology", active: false, baseUrl: null }];
const cands = [{ facilityId: "rad-nile-1", orgId: "org_nile", name: "Nile Imaging", modalities: ["CT"] }, { facilityId: "rad-nile-2", orgId: "org_nile", name: "Nile Imaging East", modalities: ["US"] }, { facilityId: "rad-moved", orgId: "org_nile", name: "Moved Centre" }];
const links = [
  { facilityId: "rad-nile-1", facilityName: "Nile Imaging", registrationId: "reg_rad_1", registrationName: "Nile Radiology", registrationActive: true, radiologyOrgId: "org_nile", linkedBy: "sa1", note: null, updatedAt: "2026-12-03T10:00:00Z" },
  { facilityId: "rad-moved", facilityName: "Moved Centre", registrationId: "reg_rad_2", registrationName: "Old Radiology", registrationActive: false, radiologyOrgId: "org_old", linkedBy: "sa1", note: null, updatedAt: "2026-12-01T10:00:00Z" },
];
const records = [{ facilityId: "rad-nile-1", name: "Nile Imaging", effectiveVerification: "NOT_VERIFIED", licenceNo: null, licenceValidUntil: null, radiationLicenceValidUntil: null, licenceSource: null, licenceEvidenceBy: null },
  { facilityId: "rad-moved", name: "Moved Centre", effectiveVerification: "VERIFIED", licenceNo: "SYN-9", licenceValidUntil: "2030-01-01T00:00:00Z", radiationLicenceValidUntil: null, licenceSource: "OPS_ENTRY", licenceEvidenceBy: "ops_9" }];
function api(puts: { url: string; body: unknown }[] = [], candidates: () => Response = () => HttpResponse.json(cands), evidence: () => Response = () => HttpResponse.json(records[0])) {
  server.use(
    http.get("/api/v1/admin/imaging/facilities", () => HttpResponse.json(records)),
    http.put("/api/v1/admin/imaging/facility-review/:id/licence-evidence", async ({ request }) => { puts.push({ url: new URL(request.url).pathname, body: await request.json() }); return evidence(); }),
    http.get("/api/v1/admin/imaging/radiology-registrations", () => HttpResponse.json(regs)),
    http.get("/api/v1/admin/imaging/radiology-registrations/:id/facilities", candidates),
    http.get("/api/v1/admin/imaging/radiology-links", () => HttpResponse.json(links)),
    http.put("/api/v1/admin/imaging/facilities/:id/radiology-link", async ({ request }) => { puts.push({ url: new URL(request.url).pathname, body: await request.json() }); return HttpResponse.json({ unchanged: false }); }),
  );
}
const mount = (lang: "en" | "ar" = "en") => renderOps(<Routes><Route path="/imaging-links" element={<ImagingLinksPage />} /></Routes>, { route: "/imaging-links", lang });

describe("imaging facility to Radiology registration links (G-XP-01 2c-A)", () => {
  it("lists links and the centre's facilities; linked, unlinked and linked-elsewhere are distinct; a link sends the facility's organisation", async () => {
    const puts: { url: string; body: unknown }[] = []; api(puts); mount();
    await waitFor(() => expect(screen.getAllByTestId("img-link-row")).toHaveLength(2));
    expect(screen.getByTestId("img-link-flag").textContent).toMatch(/KX_IMAGING_HTTP_ENABLED/);
    expect(screen.getByRole("option", { name: /Old Radiology \(inactive\)/ })).toBeDisabled();
    await userEvent.selectOptions(screen.getByTestId("img-link-registration"), "reg_rad_1");
    await waitFor(() => expect(screen.getAllByTestId("img-link-cand")).toHaveLength(3));
    const [c1, c2, c3] = screen.getAllByTestId("img-link-cand");
    expect(c1.textContent).toMatch(/Linked/); expect(within(c1).queryByRole("button")).toBeNull();
    expect(c3.textContent).toMatch(/Linked to another registration/);
    await userEvent.click(within(c2).getByRole("button", { name: /Link/ }));
    await waitFor(() => expect(puts).toHaveLength(1));
    expect(puts[0]).toEqual({ url: "/api/v1/admin/imaging/facilities/rad-nile-2/radiology-link", body: { registrationId: "reg_rad_1", radiologyOrgId: "org_nile" } });
  });

  it("a re-link asks for a reason of at least 3 characters and sends relink with the note", async () => {
    const puts: { url: string; body: unknown }[] = []; api(puts); mount();
    await waitFor(() => expect(screen.getAllByTestId("img-link-row")).toHaveLength(2));
    await userEvent.selectOptions(screen.getByTestId("img-link-registration"), "reg_rad_1");
    await waitFor(() => expect(screen.getAllByTestId("img-link-cand")).toHaveLength(3));
    await userEvent.click(within(screen.getAllByTestId("img-link-cand")[2]).getByRole("button", { name: /Re-link/ }));
    const confirm = await screen.findByTestId("img-link-confirm");
    await userEvent.type(screen.getByTestId("img-link-note"), "ab"); expect(confirm).toBeDisabled();
    await userEvent.type(screen.getByTestId("img-link-note"), "c centre migrated"); await userEvent.click(confirm);
    await waitFor(() => expect(puts).toHaveLength(1));
    expect(puts[0]!.body as Record<string, unknown>).toEqual({ registrationId: "reg_rad_1", radiologyOrgId: "org_nile", relink: true, note: "abc centre migrated" });
  });

  it("an unreachable centre shows an error instead of an empty list", async () => {
    api([], () => HttpResponse.json({ code: "PORT_UNAVAILABLE" }, { status: 503 })); mount();
    await userEvent.selectOptions(await screen.findByTestId("img-link-registration"), "reg_rad_1");
    expect(await screen.findByTestId("img-link-cand-error")).toBeInTheDocument();
  });

  it("ops admin (not super admin) reads but gets no link buttons; the route is open to ops roles only", async () => {
    api(); void i18n.changeLanguage("en"); configureApi({ getToken: async () => "t" });
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><AuthContext.Provider value={{ status: "signedIn", user: { sub: "o1", name: "Ops", token: "t", roles: ["ops_admin"] }, login: async () => {}, logout: async () => {}, completeLogin: async () => "/" }}><MemoryRouter initialEntries={["/imaging-links"]}><Routes><Route path="/imaging-links" element={<ImagingLinksPage />} /></Routes></MemoryRouter></AuthContext.Provider></QueryClientProvider>);
    expect(await screen.findByTestId("img-link-readonly")).toBeInTheDocument();
    await userEvent.selectOptions(await screen.findByTestId("img-link-registration"), "reg_rad_1");
    await waitFor(() => expect(screen.getAllByTestId("img-link-cand")).toHaveLength(3));
    expect(screen.queryAllByRole("button")).toHaveLength(0); // linking and licence evidence are super admin only
    expect(canOpen(["ops_admin"], "/imaging-links")).toBe(true);
    expect(canOpen(["kiorly_ops"], "/imaging-links")).toBe(false);
    expect(canOpen(["finance"], "/imaging-links")).toBe(false);
  });

  it("licence evidence: the column shows what is on record and where it came from; the dialog needs number, date and document location and sends only filled fields; a pending decision is explained", async () => {
    const puts: { url: string; body: unknown }[] = []; api(puts); mount();
    await waitFor(() => expect(screen.getAllByTestId("img-link-row")).toHaveLength(2));
    const lic = screen.getAllByTestId("img-link-licence");
    expect(lic[0].textContent).toMatch(/No licence on record/); expect(lic[1].textContent).toMatch(/SYN-9.*entered by ops/);
    await userEvent.click(within(lic[0]).getByTestId("img-link-evidence"));
    const save = await screen.findByTestId("img-lic-save"); expect(save).toBeDisabled();
    await userEvent.type(screen.getByTestId("img-lic-licenceNo"), "LIC-1");
    await userEvent.type(screen.getByTestId("img-lic-licenceValidUntil"), "2030-01-01");
    await userEvent.type(screen.getByTestId("img-lic-issuer"), "Synthetic Authority");
    expect(save).toBeDisabled(); // the document location is required
    await userEvent.type(screen.getByTestId("img-lic-documentRef"), "drive://lic-1.pdf");
    await userEvent.click(save);
    await waitFor(() => expect(puts).toHaveLength(1));
    expect(puts[0]).toEqual({ url: "/api/v1/admin/imaging/facility-review/rad-nile-1/licence-evidence", body: { licenceNo: "LIC-1", issuer: "Synthetic Authority", licenceValidUntil: "2030-01-01", documentRef: "drive://lic-1.pdf" } });
  });

  it("licence evidence refused while a decision is pending shows why", async () => {
    api([], undefined, () => HttpResponse.json({ code: "PROPOSAL_PENDING", message: "x" }, { status: 409 })); mount();
    await waitFor(() => expect(screen.getAllByTestId("img-link-row")).toHaveLength(2));
    await userEvent.click(within(screen.getAllByTestId("img-link-licence")[0]).getByTestId("img-link-evidence"));
    await userEvent.type(await screen.findByTestId("img-lic-licenceNo"), "LIC-1"); await userEvent.type(screen.getByTestId("img-lic-licenceValidUntil"), "2030-01-01"); await userEvent.type(screen.getByTestId("img-lic-documentRef"), "drive://x"); await userEvent.type(screen.getByTestId("img-lic-issuer"), "Authority");
    await userEvent.click(screen.getByTestId("img-lic-save"));
    expect(await screen.findByText(/decision is pending/)).toBeInTheDocument();
  });

  it("renders in Arabic", async () => {
    api(); mount("ar");
    await waitFor(() => expect(screen.getAllByTestId("img-link-row")).toHaveLength(2));
    expect(screen.getByText("المنشآت المرتبطة")).toBeInTheDocument();
  });
});
