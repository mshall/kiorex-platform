import type { ReactElement } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import i18n from "@/i18n";
import { ThemeProvider } from "@/theme";
import { careErrorKey, fieldError, formComplete, sessionsText, toPickerDays, type CarePlan } from "@/modules/care/api";
import en from "@/i18n/locales/en.json";
import ar from "@/i18n/locales/ar.json";

const q = <T,>(data: T) => ({ data, isLoading: false, error: null, refetch: jest.fn() });
const mockAccept = { mutate: jest.fn(), isPending: false, error: null as unknown, reset: jest.fn() };
const mockTick = { mutate: jest.fn(), isPending: false, error: null as unknown };
const PLAN = (o: Partial<CarePlan> = {}): CarePlan => ({ planRef: "pl1", version: 2, kind: "TREATMENT", title: "Back plan", state: "PRESENTED", phases: [{ phase: 1, title: "A", items: [{ ref: "a", label: "Session", sessionsPlanned: 10, sessionsDone: 4, status: "IN_PROGRESS" }] }], estimate: { currency: "EGP", totalMinor: 400000, patientShareMinor: 400000, lines: [{ code: "PT", label: "Session", quantity: 10, unitMinor: 40000 }] }, estimateSha256: "a".repeat(64), acceptanceWording: { status: "APPROVED", text: "I accept the plan." }, sessions: { done: 4, planned: 10, left: 6 }, acceptable: "OK", ...o });
const mockState = { plans: [PLAN()] as CarePlan[] };
jest.mock("@/modules/care/api", () => {
  const actual = jest.requireActual("@/modules/care/api");
  return { ...actual,
    useCareBookings: () => ({ data: [{ id: "b1", providerId: "vp1.p", product: "PHYSIO", providerName: "Demo Physio", serviceRef: "s", serviceName: "Session", startsAt: "2030-01-11T08:00:00Z", endsAt: "2030-01-11T09:00:00Z", status: "CONFIRMED", holdExpiresAt: null, bookingRef: "mb", deposit: null }], isLoading: false, error: null }),
    useCareForms: () => ({ data: [{ providerId: "vp1.p", product: "PHYSIO", providerName: "Demo Physio", forms: [{ templateRef: "pain-nrs", version: 1, kind: "OUTCOME", title: "Pain score", reason: "OUTCOME_CHECK", trend: { points: [{ at: "2030-01-01", score: 14, max: 20 }, { at: "2030-01-08", score: 5, max: 20 }], change: -9, improved: true } }] }], isLoading: false, error: null }),
    useCarePlans: () => ({ data: [{ providerId: "vp1.p", product: "PHYSIO", providerName: "Demo Physio", plans: mockState.plans }], isLoading: false, error: null }),
    useCareProgrammes: () => ({ data: [{ providerId: "vp1.p", product: "PHYSIO", providerName: "Demo Physio", programmes: [{ programmeRef: "h", title: "Home exercises", date: "2030-01-10", today: [{ exercise: { ref: "ex1", name: "Bridge", sets: 2, reps: 10, perDay: 2 }, due: 2, done: 0 }], adherence: { rate: 40, due: 10, done: 4, byDay: [] } }] }], isLoading: false, error: null }),
    useAcceptPlan: () => mockAccept, useTickExercise: () => mockTick, useReleaseCare: () => ({ mutate: jest.fn(), isPending: false, error: null }),
  };
});
jest.mock("@/components/feature", () => ({ RequireAuth: ({ children }: { children: ReactElement }) => children }));
jest.mock("@/components/FamilySwitcher", () => ({ FamilySwitcher: () => null }));
jest.mock("@/hooks/usePatient", () => ({ usePatient: () => ({ selected: { id: "me", name: "Me", relationship: "self" } }) }));
const mockPush = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush, back: jest.fn(), replace: jest.fn() }) }));
import CareHub from "../../app/(tabs)/(more)/care/index";

const setLang = (l: string) => act(async () => { await i18n.changeLanguage(l); });
const wrap = (ui: ReactElement) => render(<SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 800 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}><ThemeProvider>{ui}</ThemeProvider></SafeAreaProvider>);
beforeEach(() => { mockState.plans = [PLAN()]; mockAccept.mutate.mockReset(); mockTick.mutate.mockReset(); mockPush.mockReset(); });
afterEach(async () => { await setLang("ar"); });

describe("care helpers (same as the web)", () => {
  it("maps days to picker slots, errors to messages, answers to field errors", () => {
    expect(toPickerDays({ timezone: "Africa/Cairo", service: { serviceRef: "x", name: "x", durationMinutes: 30, atHome: false, priceMinor: null, currency: "EGP", depositMinor: null }, days: [{ date: "2030-01-11", slots: [{ startsAt: "a", endsAt: "b" }] }] })[0]![1][0]).toMatchObject({ startsAt: "a", visitTypeId: "x" });
    expect(careErrorKey("SLOT_UNAVAILABLE")).toBe("TAKEN");
    const f = { key: "n", kind: "SCALE" as const, label: "n", min: 0, max: 10, required: true };
    expect([fieldError(f, undefined), fieldError(f, 11), fieldError(f, 3)]).toEqual(["REQUIRED", "RANGE", null]);
    expect(formComplete({ fields: [f], requiresSignature: false }, { n: 3 }, "")).toBe(true);
    expect(sessionsText({ done: 4, planned: 10, left: 6 })).toEqual({ left: 6, planned: 10, pct: 40 });
  });
  it("the care strings exist in both languages with the same keys", () => {
    const flat = (o: unknown, p = ""): string[] => (o && typeof o === "object" ? Object.entries(o as Record<string, unknown>).flatMap(([k, v]) => flat(v, p ? `${p}.${k}` : k)) : [p]);
    expect(flat((en as Record<string, unknown>).care).sort()).toEqual(flat((ar as Record<string, unknown>).care).sort());
  });
});

describe("My care (app)", () => {
  it("shows booking entry points, what is coming up, the score trend, sessions left and today's exercises", async () => {
    await setLang("en");
    await wrap(<CareHub />);
    expect(screen.getByTestId("care-booking")).toBeTruthy();
    expect(screen.getByTestId("care-score-change").props.children.join("")).toContain("9 points better");
    expect(screen.getByText("6 of 10 sessions left")).toBeTruthy();
    expect(screen.getByTestId("care-exercise-done").props.children).toBe("Done 0 of 2");
    await fireEvent.press(screen.getByTestId("care-book-PHYSIO"));
    expect(mockPush).toHaveBeenCalledWith("/care/book/PHYSIO");
  });
  it("accepts a plan with the version and digest shown; ticks an exercise", async () => {
    await setLang("en");
    await wrap(<CareHub />);
    await fireEvent.press(screen.getByTestId("care-plan-accept"));
    await fireEvent.press(screen.getByTestId("care-accept-confirm"));
    expect(mockAccept.mutate).toHaveBeenCalledWith(expect.objectContaining({ providerId: "vp1.p", planRef: "pl1", planVersion: 2, estimateSha256: "a".repeat(64) }), expect.anything());
    await fireEvent.press(screen.getByTestId("care-exercise-tick"));
    expect(mockTick.mutate).toHaveBeenCalledWith(expect.objectContaining({ programmeRef: "h", exerciseRef: "ex1", done: 1, date: "2030-01-10" }));
  });
  it("a plan kept for in-person acceptance says why and offers no button; renders in Arabic", async () => {
    mockState.plans = [PLAN({ acceptable: "WORDING_NOT_APPROVED" })];
    await setLang("ar");
    await wrap(<CareHub />);
    expect(screen.queryByTestId("care-plan-accept")).toBeNull();
    expect(screen.getByTestId("care-plan-why")).toBeTruthy();
    expect(screen.getByText("متبقٍ 6 من 10 جلسات")).toBeTruthy();
  });
});
