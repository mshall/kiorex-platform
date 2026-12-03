import type { ReactElement } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import i18n from "@/i18n";
import { ThemeProvider } from "@/theme";
import { ApiError } from "@/api/errors";
import { cleanCode, linkErrorKey, linkFormValid, nextVisit, planProgress, showTotal, sortPlans, type DentalClinicHome, type DentalPlan } from "@/modules/dental/api";
import en from "@/i18n/locales/en.json";
import ar from "@/i18n/locales/ar.json";

const mockHome = { current: { data: undefined as { items: DentalClinicHome[] } | undefined, isLoading: false, error: null as unknown, refetch: jest.fn() } };
const mockRequest = { mutate: jest.fn(), isPending: false, isError: false }; const mockLink = { mutate: jest.fn(), isPending: false, error: null as unknown, reset: jest.fn() }; const mockUnlink = { mutate: jest.fn(), isPending: false };
jest.mock("@/modules/dental/api", () => ({ ...jest.requireActual("@/modules/dental/api"), useDentalHome: () => mockHome.current, useLinkDental: () => mockLink, useRequestDentalVisit: () => mockRequest, useUnlinkDental: () => mockUnlink }));
jest.mock("@/components/feature", () => ({ RequireAuth: ({ children }: { children: ReactElement }) => children }));
jest.mock("expo-router", () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn() }) }));
jest.mock("@/modules/dental/InvoicesSection", () => () => null); // invoices and payments have their own tests (dental-pay.test.ts, Playwright)
import DentalCare from "../../app/(tabs)/(more)/dental/index";

const setLang = (l: string) => act(async () => { await i18n.changeLanguage(l); });
const wrap = (ui: ReactElement) => render(<SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 800 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}><ThemeProvider>{ui}</ThemeProvider></SafeAreaProvider>);
const PLAN = (o: Partial<DentalPlan> = {}): DentalPlan => ({ id: "pl1", version: 1, state: "PRESENTED", currency: "EGP", totalMinor: 110000, phases: [{ phase: 1, items: [{ id: "i1", procedureCode: "KD-EXAM", status: "DONE", sessionsPlanned: 1, sessionsDone: 1, priceMinor: 30000 }, { id: "i2", procedureCode: "KD-FILL-COMP", tooth: 16, surfaces: ["O"], status: "PLANNED", sessionsPlanned: 1, sessionsDone: 0, priceMinor: 80000 }] }], ...o });
const HOME = (o: Partial<DentalClinicHome> = {}): DentalClinicHome => ({ id: "l1", linkId: "l1", clinic: { id: "c1", name: "Nile Smile Dental" }, plans: [PLAN()], appointments: [{ id: "a1", start: new Date(Date.now() + 5 * 86400000).toISOString(), end: new Date(Date.now() + 5 * 86400000 + 1800000).toISOString(), state: "BOOKED", reason: "Check-up" }], recalls: [{ id: "r1", kind: "CHECKUP", dueOn: "2027-06-01" }], ...o });
beforeEach(() => { mockHome.current = { data: { items: [HOME()] }, isLoading: false, error: null, refetch: jest.fn() }; for (const m of [mockRequest.mutate, mockLink.mutate, mockUnlink.mutate, mockLink.reset]) m.mockReset(); mockLink.error = null; });
afterEach(async () => { await setLang("ar"); });

describe("helpers", () => {
  it("progress counts finished items; presented plans come first, then in progress, accepted, completed", () => {
    expect(planProgress(PLAN())).toEqual({ done: 1, total: 2 });
    expect(sortPlans([PLAN({ id: "c", state: "COMPLETED" }), PLAN({ id: "a", state: "ACCEPTED" }), PLAN({ id: "p", state: "PRESENTED" }), PLAN({ id: "i", state: "IN_PROGRESS" })]).map((p) => p.id)).toEqual(["p", "i", "a", "c"]);
  });
  it("the next visit is the earliest future booked or confirmed one", () => {
    const now = Date.parse("2027-03-01T00:00:00Z"); const ap = (id: string, d: string, s = "BOOKED") => ({ id, start: d, end: d, state: s, reason: "" });
    expect(nextVisit({ appointments: [ap("x", "2027-03-05T09:00:00Z"), ap("y", "2027-03-02T09:00:00Z"), ap("z", "2027-03-01T09:00:00Z", "CANCELLED"), ap("w", "2027-02-01T09:00:00Z")] }, now)!.id).toBe("y"); expect(nextVisit({ appointments: [] }, now)).toBeNull();
  });
  it("code and clinic validation; a total is shown only when every item was priced", () => {
    expect(cleanCode(" ab-12 cd ")).toBe("ab-12 cd"); expect(cleanCode("  DENTAL-OK ")).toBe("DENTAL-OK"); expect(linkFormValid("clinic-1", "DENTAL-OK")).toBe(true); expect(linkFormValid("clinic-1", " DENTAL-OK ")).toBe(true); expect(linkFormValid("clinic-1", "x".repeat(21))).toBe(false); expect(linkFormValid("clinic-1", "A1B2C3D4E5")).toBe(true); expect(linkFormValid("", "A1B2C3D4E5")).toBe(false); expect(linkFormValid("clinic-1", "A1")).toBe(false); expect(linkFormValid("bad id", "A1B2C3D4E5")).toBe(false);
    expect(showTotal({ totalMinor: 0 })).toBe(true); expect(showTotal({ totalMinor: null })).toBe(false);
    expect(linkErrorKey("LINK_CODE_INVALID")).toBe("LINK_CODE_INVALID"); expect(linkErrorKey("DENTAL_UNAVAILABLE")).toBe("UNAVAILABLE"); expect(linkErrorKey("WHATEVER")).toBe("GENERIC");
  });
});

describe("strings", () => {
  const keys = (o: unknown, p = ""): string[] => (o && typeof o === "object" ? Object.entries(o).flatMap(([k, v]) => keys(v, p ? `${p}.${k}` : k)) : [p]);
  it("Arabic and English have the same dental keys, every procedure of the catalogue has a plain-language name, none empty", () => {
    expect(keys((ar as any).dentalCare).sort()).toEqual(keys((en as any).dentalCare).sort());
    for (const k of keys((en as any).dentalCare)) { expect(k.split(".").reduce((a: any, x) => a?.[x], (en as any).dentalCare).length).toBeGreaterThan(0); expect(k.split(".").reduce((a: any, x) => a?.[x], (ar as any).dentalCare).length).toBeGreaterThan(0); }
    const codes = ["KD-EXAM", "KD-SCALE", "KD-FLUOR", "KD-SEAL", "KD-FILL-COMP", "KD-FILL-GIC", "KD-PULPOTOMY", "KD-RCT", "KD-SRP-Q", "KD-PERIO-MAINT", "KD-CROWN", "KD-BRIDGE-PONTIC", "KD-DENTURE-C", "KD-IMPLANT", "KD-IMPLANT-CROWN", "KD-EXTRACT", "KD-EXTRACT-SURG", "KD-BIOPSY", "KD-ORTHO-FIXED", "KD-ORTHO-ALIGNER", "KD-RETAINER"];
    for (const c of codes) { expect((en as any).dentalCare.proc[c]).toBeTruthy(); expect((ar as any).dentalCare.proc[c]).toBeTruthy(); }
  });
});

describe("My dental care screen", () => {
  it("shows the clinic, the next visit, the recall and the plan with its estimate; the privacy note is always there", async () => {
    await setLang("en"); await wrap(<DentalCare />);
    expect(screen.getByTestId("dental-privacy")).toBeTruthy(); expect(screen.getByText("Nile Smile Dental")).toBeTruthy(); expect(screen.getByTestId("dental-next-visit")).toBeTruthy(); expect(screen.getByTestId("dental-recall")).toBeTruthy();
    expect(screen.getByTestId("dental-plan-state")).toHaveTextContent("Waiting for your decision"); expect(screen.getByTestId("dental-plan-total")).toBeTruthy(); expect(screen.getByText(/1 of 2 done/)).toBeTruthy(); expect(screen.getByText(/Filling/)).toBeTruthy();
  });
  it("hides the total when a price is missing and says so; never shows zero", async () => {
    await setLang("en"); mockHome.current.data = { items: [HOME({ plans: [PLAN({ totalMinor: null })] })] }; await wrap(<DentalCare />);
    expect(screen.queryByTestId("dental-plan-total")).toBeNull(); expect(screen.getByText(/Some prices are not set yet/)).toBeTruthy();
  });
  it("Arabic: the plan state and the privacy note are in Arabic", async () => {
    await setLang("ar"); await wrap(<DentalCare />); expect(screen.getByTestId("dental-plan-state")).toHaveTextContent("بانتظار قرارك"); expect(screen.getByText(/لا يخزنها كيوريكس/)).toBeTruthy();
  });
  it("a clinic that is down shows its name and a notice, and the request button is disabled", async () => {
    await setLang("en"); mockHome.current.data = { items: [HOME({ plans: [], appointments: [], recalls: [], unavailable: true })] }; await wrap(<DentalCare />);
    expect(screen.getByTestId("dental-clinic-down")).toBeTruthy(); expect(screen.getByText("Nile Smile Dental")).toBeTruthy(); expect(screen.getByTestId("dental-request").props.accessibilityState.disabled).toBe(true);
  });
  it("asking for a visit sends the link id once and shows the clinic's answer", async () => {
    await setLang("en"); mockRequest.mutate.mockImplementation((_id: string, o: { onSuccess: (r: { duplicate: boolean }) => void }) => o.onSuccess({ duplicate: false })); await wrap(<DentalCare />);
    await fireEvent.press(screen.getByTestId("dental-request")); expect(mockRequest.mutate).toHaveBeenCalledWith("l1", expect.anything()); expect(await screen.findByText(/The clinic will contact you to book/)).toBeTruthy();
  });
  it("linking needs a clinic and a valid code; a refused code shows a plain message", async () => {
    await setLang("en"); await wrap(<DentalCare />); await fireEvent.press(screen.getByTestId("dental-link-open")); expect(screen.getByTestId("dental-link-save").props.accessibilityState.disabled).toBe(true);
    await fireEvent.changeText(screen.getByTestId("dental-orgref"), "clinic-1"); await fireEvent.changeText(screen.getByTestId("dental-code"), " DENTAL-OK "); expect(screen.getByTestId("dental-link-save").props.accessibilityState.disabled).toBe(false);
    await fireEvent.press(screen.getByTestId("dental-link-save")); expect(mockLink.mutate).toHaveBeenCalledWith({ orgRef: "clinic-1", code: "DENTAL-OK" }, expect.anything()); // dashes and case kept, only the outer spaces trimmed
  });
  it("unlinking asks first and then sends the link id", async () => {
    await setLang("en"); await wrap(<DentalCare />); await fireEvent.press(screen.getByTestId("dental-unlink")); expect(mockUnlink.mutate).not.toHaveBeenCalled(); expect(await screen.findByText(/will no longer be shown here/)).toBeTruthy(); await fireEvent.press(screen.getByTestId("dental-unlink-confirm")); expect(mockUnlink.mutate).toHaveBeenCalledWith("l1", expect.anything());
  });
  it("the flag being off renders the standard unavailable state, not an error", async () => {
    await setLang("en"); const e = new ApiError(403, "FEATURE_DISABLED", "off", { key: "dental.patient_app", scope: "global" } as never); mockHome.current = { data: undefined, isLoading: false, error: e, refetch: jest.fn() }; await wrap(<DentalCare />); expect(screen.queryByTestId("dental-clinic")).toBeNull(); expect(screen.getByTestId("dental-privacy")).toBeTruthy();
  });
  it("no clinic linked: explains how to link", async () => { await setLang("en"); mockHome.current.data = { items: [] }; await wrap(<DentalCare />); expect(screen.getByText("No dental clinic linked")).toBeTruthy(); expect(screen.getByTestId("dental-link-open")).toBeTruthy(); });
});
