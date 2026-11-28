import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { http, HttpResponse } from "msw";
import { Route, Routes } from "react-router-dom";
import { server } from "@/test/mocks/server";
import { renderOps } from "@/test/utils";
import ReferenceCataloguesPage from "@/pages/ReferenceCataloguesPage";
import { importActions, filterQueryForTest } from "@/lib/referenceCataloguesLogicTestShim";
import { filterQuery, type CatalogueInfo, type ImportView, type Overview } from "@/api/referenceCatalogues";

const B = "/api/v1/admin/reference-catalogues";
const LOINC = "This material contains content from LOINC (http://loinc.org). LOINC is copyright (c) Regenstrief Institute, Inc. TEST COPY OF THE NOTICE";
const cat = (o: Partial<CatalogueInfo> = {}): CatalogueInfo => ({ kind: "DRUG_EG", name: "Registered medicines (Egyptian Drug Authority)", nameAr: "المستحضرات الدوائية المسجلة", licenceCode: null, attributionText: "Source: EDA TEST", exportAllowed: false, snapshotSeq: 0, asOf: null, sourceName: null, sourceVersion: null, itemCount: 0, pendingApprovals: 0, ...o });
const overview = (o: Partial<Overview> = {}): Overview => ({ catalogues: [cat(), cat({ kind: "LAB_LOINC", name: "Laboratory tests (LOINC)", nameAr: "الفحوص المعملية", exportAllowed: true })], capabilities: { canImport: true, canApprove: true, you: "super_1" }, loincNotice: LOINC, ...o });
const item = (k: string, o: Record<string, unknown> = {}) => ({ itemKey: k, version: 1, status: "ACTIVE", code: k, nameEn: `TEST ${k}`, nameAr: "اختبار", subtitle: "TEST-GENERIC", form: "TEST-FORM", group: "HUMAN", lifecycle: "VALID", payload: { edaRegNo: k }, snapshotSeq: 1, effectiveFrom: "2026-11-28T00:00:00Z", source: { name: "TEST file", asOf: "2026-11-01", licenceCode: "TEST_FIXTURE", sourceVersion: null }, ...o });
const imp = (o: Partial<ImportView> = {}): ImportView => ({ id: "rim_abc123def456", kind: "DRUG_EG", status: "PENDING_APPROVAL", mode: "FULL", restoreOfSeq: null, fileName: "TEST.csv", fileSha256: "a".repeat(64), fileBytes: 2048, rowCount: 3, sourceName: "TEST source", licenceCode: "TEST_FIXTURE", licenceEvidenceRef: "TEST-EVIDENCE", sourceAsOf: "2026-11-01", sourceVersion: null, note: null, errorCount: 0, warningCount: 0, warningsAcknowledged: false, mapping: { _detected: { edaRegNo: "Reg No" } }, distinctValues: null, diff: { baseSnapshotSeq: 0, added: 3, changed: 0, unchanged: 0, reinstated: 0, withdrawn: 0, currentActive: 0, largeRemoval: false, samples: { added: [{ code: "TEST-REG-1", name: "TEST ONE" }], changed: [], withdrawn: [] } }, createdBy: "super_1", createdByEmail: "a@example.com", createdAt: "2026-11-28T00:00:00Z", submittedAt: null, decidedBy: null, decidedAt: null, decisionNote: null, appliedSnapshotSeq: null, ...o });
const mount = (lang: "en" | "ar" = "en", route = "/reference-catalogues") => renderOps(<Routes><Route path="/reference-catalogues" element={<ReferenceCataloguesPage />} /></Routes>, { route, lang });
const base = (ov: Overview, extra: Parameters<typeof server.use> = [] as never) => server.use(...extra, http.get(B, () => HttpResponse.json(ov)), http.get(`${B}/:kind/facets`, () => HttpResponse.json({ form: ["TEST-FORM"], group: ["HUMAN"], lifecycle: ["VALID"] })), http.get(`${B}/:kind/items`, () => HttpResponse.json({ catalogue: cat(), items: [], nextCursor: null })));

describe("Reference catalogues (Kiorly admin)", () => {
  it("empty catalogue: says the national list is being licensed, shows permission pending, no table", async () => {
    base(overview()); mount();
    expect(await screen.findByTestId("empty-state")).toHaveTextContent(/being licensed/i);
    expect(screen.getByTestId("prov-DRUG_EG")).toHaveTextContent(/permission pending/i);
    expect(screen.queryByTestId("items-table")).toBeNull();
    expect(screen.getByTestId("export-btn")).toBeDisabled(); expect(screen.getByTestId("export-off")).toBeInTheDocument();
    expect(screen.getByText(/read-only for pharmacies and labs/i)).toBeInTheDocument();
  });

  it("items table: source badge, licence chip, as-of, version, Arabic name in RTL cell, withdrawn flag; no edit control anywhere", async () => {
    const c = cat({ licenceCode: "EDA_WRITTEN_PERMISSION", snapshotSeq: 2, asOf: "2026-11-01", itemCount: 2, sourceName: "TEST file" });
    base(overview({ catalogues: [c, cat({ kind: "LAB_LOINC" })] }), [http.get(`${B}/DRUG_EG/items`, () => HttpResponse.json({ catalogue: c, items: [item("TEST-REG-0001"), item("TEST-REG-0002", { status: "WITHDRAWN" })], nextCursor: "abc" }))] as never);
    mount();
    const row = await screen.findByTestId("row-TEST-REG-0001");
    expect(within(row).getByText("TEST-GENERIC")).toBeInTheDocument(); expect(within(row).getByText("اختبار").closest("td")).toHaveAttribute("dir", "rtl");
    expect(within(screen.getByTestId("row-TEST-REG-0002")).getByText(/withdrawn by source/i)).toBeInTheDocument();
    const pv = within(screen.getByTestId("prov-DRUG_EG")); expect(pv.getByTestId("source-badge")).toBeInTheDocument(); expect(pv.getByTestId("as-of")).toHaveTextContent("2026-11-01"); expect(pv.getByTestId("licence-chip")).toHaveTextContent(/EDA written permission/i);
    expect(screen.getByTestId("load-more")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /edit|delete/i })).toBeNull();
  });

  it("LOINC: the required notice and the release are shown above the list, and a third-party notice on the detail", async () => {
    const c = cat({ kind: "LAB_LOINC", licenceCode: "LOINC_LICENCE", snapshotSeq: 1, itemCount: 1, sourceVersion: "TEST 0.0", asOf: "2026-11-01", exportAllowed: true });
    server.use(http.get(B, () => HttpResponse.json(overview({ catalogues: [cat(), c] }))), http.get(`${B}/:kind/facets`, () => HttpResponse.json({ form: [], group: [], lifecycle: [] })),
      http.get(`${B}/LAB_LOINC/items`, () => HttpResponse.json({ catalogue: c, items: [item("990041-6", { payload: { loincNum: "990041-6", externalCopyrightNotice: "TEST third-party notice" } })], nextCursor: null })),
      http.get(`${B}/LAB_LOINC/items/990041-6`, () => HttpResponse.json({ catalogue: c, current: item("990041-6", { payload: { loincNum: "990041-6", externalCopyrightNotice: "TEST third-party notice" } }), history: [{ ...item("990041-6"), importId: "x", effectiveTo: null, evidenceRef: "TEST-EV" }] })));
    mount("en", "/reference-catalogues?kind=LAB_LOINC");
    expect(await screen.findByTestId("loinc-notice")).toHaveTextContent(/This material contains content from LOINC/);
    expect(screen.getByTestId("loinc-notice")).toHaveTextContent("TEST 0.0");
    expect(within(screen.getByTestId("prov-LAB_LOINC")).getByTestId("licence-chip")).toHaveTextContent(/LOINC licence/i);
    await userEvent.click(await screen.findByTestId("open-990041-6"));
    expect(await screen.findByTestId("third-party-notice")).toHaveTextContent("TEST third-party notice");
  });

  it("Arabic: the page is RTL-safe, strings are Arabic, codes stay left-to-right", async () => {
    base(overview()); mount("ar");
    expect(await screen.findByTestId("empty-state")).toHaveTextContent(/قيد الترخيص/);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("الكتالوجات المرجعية");
  });

  it("maker sees upload and is told a different admin must approve; cannot approve own import", async () => {
    base(overview(), [http.get(`${B}/DRUG_EG/imports`, () => HttpResponse.json({ items: [imp()] })), http.get(`${B}/imports/rim_abc123def456`, () => HttpResponse.json(imp())), http.get(`${B}/imports/:id/issues`, () => HttpResponse.json({ items: [], nextCursor: null }))] as never);
    mount("en", "/reference-catalogues?tab=imports");
    await userEvent.click(await screen.findByTestId("open-import-rim_abc123def456"));
    expect(await screen.findByTestId("awaiting-other")).toBeInTheDocument();
    expect(screen.queryByTestId("approve-import")).toBeNull(); expect(screen.queryByTestId("file-upload")).toBeNull();
    expect(screen.getByTestId("diff-added")).toHaveTextContent("3");
  });

  it("a different super admin sees the comparison, must write a note to reject, and approving posts to the API", async () => {
    let approved = false; let rejectBody: unknown = null;
    base(overview({ capabilities: { canImport: true, canApprove: true, you: "super_2" } }), [
      http.get(`${B}/DRUG_EG/imports`, () => HttpResponse.json({ items: [imp()] })), http.get(`${B}/imports/rim_abc123def456`, () => HttpResponse.json(imp())), http.get(`${B}/imports/:id/issues`, () => HttpResponse.json({ items: [], nextCursor: null })),
      http.post(`${B}/imports/rim_abc123def456/approve`, () => { approved = true; return HttpResponse.json(imp({ status: "APPLIED" })); }), http.post(`${B}/imports/rim_abc123def456/reject`, async ({ request }) => { rejectBody = await request.json(); return HttpResponse.json(imp({ status: "REJECTED" })); })] as never);
    mount("en", "/reference-catalogues?tab=imports");
    await userEvent.click(await screen.findByTestId("open-import-rim_abc123def456"));
    expect(await screen.findByTestId("awaiting-you")).toBeInTheDocument();
    expect(screen.getByTestId("reject-import")).toBeDisabled();
    await userEvent.type(screen.getByTestId("decision-note"), "wrong file");
    await userEvent.click(screen.getByTestId("reject-import"));
    await waitFor(() => expect(rejectBody).toEqual({ note: "wrong file" }));
    await userEvent.click(screen.getByTestId("approve-import"));
    await waitFor(() => expect(approved).toBe(true));
  });

  it("a validation report with errors blocks submit; warnings need the acknowledgement box", async () => {
    const bad = imp({ status: "DRAFT", errorCount: 2, createdBy: "super_1" });
    const warn = imp({ status: "VALIDATED", warningCount: 1, createdBy: "super_1" });
    base(overview(), [http.get(`${B}/DRUG_EG/imports`, () => HttpResponse.json({ items: [bad] })), http.get(`${B}/imports/rim_abc123def456`, () => HttpResponse.json(bad)), http.get(`${B}/imports/:id/issues`, () => HttpResponse.json({ items: [{ id: 1, rowNo: 3, severity: "ERROR", code: "BAD_GTIN", message: "GTIN is wrong" }], nextCursor: null }))] as never);
    const r = mount("en", "/reference-catalogues?tab=imports");
    await userEvent.click(await screen.findByTestId("open-import-rim_abc123def456"));
    expect(await screen.findByTestId("error-count")).toHaveTextContent("2");
    expect(await screen.findByTestId("issue-list")).toHaveTextContent("BAD_GTIN");
    expect(screen.queryByTestId("submit-import")).toBeNull(); // status DRAFT: not submittable
    r.unmount();
    server.use(http.get(`${B}/DRUG_EG/imports`, () => HttpResponse.json({ items: [warn] })), http.get(`${B}/imports/rim_abc123def456`, () => HttpResponse.json(warn)));
    mount("en", "/reference-catalogues?tab=imports");
    await userEvent.click(await screen.findByTestId("open-import-rim_abc123def456"));
    expect(await screen.findByTestId("submit-import")).toBeDisabled();
    await userEvent.click(screen.getByTestId("ack-warnings"));
    expect(screen.getByTestId("submit-import")).toBeEnabled();
  });

  it("read-only roles see no import button and no actions", async () => {
    base(overview({ capabilities: { canImport: false, canApprove: false, you: "ops_1" } }), [http.get(`${B}/DRUG_EG/imports`, () => HttpResponse.json({ items: [imp()] })), http.get(`${B}/imports/rim_abc123def456`, () => HttpResponse.json(imp({ createdBy: "x" }))), http.get(`${B}/imports/:id/issues`, () => HttpResponse.json({ items: [], nextCursor: null }))] as never);
    mount("en", "/reference-catalogues?tab=imports");
    expect(await screen.findByTestId("import-read-only")).toBeInTheDocument(); expect(screen.queryByTestId("new-import")).toBeNull();
    await userEvent.click(await screen.findByTestId("open-import-rim_abc123def456"));
    await screen.findByTestId("import-status");
    for (const id of ["approve-import", "reject-import", "submit-import", "cancel-import", "file-upload"]) expect(screen.queryByTestId(id)).toBeNull();
  });

  it("logic: action matrix and query building", () => {
    const caps = { canImport: true, canApprove: true, you: "u1" };
    expect(importActions(imp({ createdBy: "u1", status: "PENDING_APPROVAL" }), caps)).toMatchObject({ approve: false, awaitingOther: true, cancel: true });
    expect(importActions(imp({ createdBy: "u2", status: "PENDING_APPROVAL" }), caps)).toMatchObject({ approve: true, awaitingYou: true, cancel: false });
    expect(importActions(imp({ createdBy: "u1", status: "APPLIED" }), caps)).toMatchObject({ approve: false, cancel: false, upload: false });
    expect(importActions(imp({ createdBy: "u1", status: "DRAFT", restoreOfSeq: 1 }), caps).upload).toBe(false);
    expect(filterQuery({ q: " alpha ", form: "TEST", hasArabic: true }, { limit: "50" })).toBe("?q=alpha&form=TEST&hasArabic=true&limit=50");
    expect(filterQueryForTest).toBe(filterQuery);
  });
});
