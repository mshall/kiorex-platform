import { documentIsRtl, isSafeViewerUrl, reportNeedsCaution, sortReports, SHARE_HOURS, type ImagingReportItem } from "@/modules/imaging/api";
import en from "@/i18n/locales/en.json";
import ar from "@/i18n/locales/ar.json";

const item = (o: Partial<ImagingReportItem>): ImagingReportItem => ({ facilityId: "f1", facilityName: "C", reportId: "r", versionNo: 1, state: "RELEASED", accession: "A", modality: "CT", signedAt: "2026-11-01T10:00:00Z", ...o });

describe("imaging results helpers", () => {
  it("flags a corrected (superseded) report and nothing else", () => {
    expect(reportNeedsCaution({ state: "SUPERSEDED" })).toBe(true);
    expect(reportNeedsCaution({ state: "RELEASED" })).toBe(false);
  });
  it("opens the viewer only for https links", () => {
    expect(isSafeViewerUrl("https://centre.example/viewer?t=1")).toBe(true);
    for (const u of ["http://centre.example", "javascript:alert(1)", "file:///etc/passwd", "https://", "", "https://a b"]) expect(isSafeViewerUrl(u)).toBe(false);
  });
  it("reads Arabic documents right to left", () => {
    expect(documentIsRtl("ar")).toBe(true); expect(documentIsRtl("AR-EG")).toBe(true); expect(documentIsRtl("en")).toBe(false);
  });
  it("sorts newest signature first and puts unsigned last without mutating the input", () => {
    const a = item({ reportId: "a", signedAt: "2026-11-01T00:00:00Z" }); const b = item({ reportId: "b", signedAt: "2026-11-20T00:00:00Z" }); const c = item({ reportId: "c", signedAt: null });
    const input = [a, c, b]; expect(sortReports(input).map((x) => x.reportId)).toEqual(["b", "a", "c"]); expect(input.map((x) => x.reportId)).toEqual(["a", "c", "b"]);
  });
  it("offers 1, 3 and 7 day links, all inside the server's 1 to 168 hour limit", () => {
    expect(SHARE_HOURS.every((h) => h >= 1 && h <= 168)).toBe(true); expect(SHARE_HOURS).toEqual([24, 72, 168]);
  });
});

describe("imaging results strings", () => {
  const keys = (o: unknown, p = ""): string[] => (o && typeof o === "object" ? Object.entries(o).flatMap(([k, v]) => keys(v, p ? `${p}.${k}` : k)) : [p]);
  it("have identical English and Arabic keys", () => {
    expect(keys((ar as never)["imaging"]).sort()).toEqual(keys((en as never)["imaging"]).sort());
  });
  it("never leave a results string empty", () => {
    for (const l of [en, ar]) for (const k of keys((l as never)["imaging"]["results"])) expect(k.length).toBeGreaterThan(0);
  });
});
