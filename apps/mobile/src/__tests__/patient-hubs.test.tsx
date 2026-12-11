import type { ReactElement } from "react";
import { Alert } from "react-native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import i18n from "@/i18n";
import { ThemeProvider } from "@/theme";
import { ar, en } from "@/i18n/modules/patient";
import { inboxTarget } from "@/modules/inbox/api";
import { topLoops } from "@/modules/care-hub/Attention";
import Notifications from "../../app/(tabs)/(more)/notifications";
import Insurance from "../../app/(tabs)/(more)/insurance";
import SurgeryCase from "../../app/(tabs)/(more)/surgery/case/[id]";

const mockPush = jest.fn();
const mockMutate = jest.fn();
const ok = <D,>(data: D) => ({ data, isLoading: false, error: null, refetch: jest.fn() });
const mockMemberships = { current: ok({ memberships: [] as Record<string, unknown>[] }) };
const mockCase = { current: ok({} as Record<string, unknown>) };
jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush }), useLocalSearchParams: () => ({ id: "c1" }) }));
jest.mock("@/components/feature", () => ({ RequireAuth: ({ children }: { children: ReactElement }) => children }));
jest.mock("@/modules/inbox/api", () => ({
  ...jest.requireActual("@/modules/inbox/api"),
  useInbox: () => ok([{ id: "n1", kind: "LAB_RESULT_RELEASED", bookingId: null, body: "Result ready", readAt: null, createdAt: "2027-03-01T09:00:00Z" }]),
  useNotificationPrefs: () => ok([{ channel: "PUSH", enabled: true }]),
  useMarkRead: () => ({ mutate: mockMutate }),
  useSetNotificationPref: () => ({ mutate: mockMutate, isPending: false }),
}));
jest.mock("@/modules/insurance/api", () => ({
  useMemberships: () => mockMemberships.current,
  useAddMembership: () => ({ mutate: mockMutate, isPending: false }),
  useEndMembership: () => ({ mutate: mockMutate }),
}));
jest.mock("@/modules/surgery/api", () => ({ ...jest.requireActual("@/modules/surgery/api"), useGet: () => mockCase.current, useAct: () => ({ mutate: mockMutate, isPending: false }) }));

const wrap = (el: ReactElement) => render(<SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 800 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}><ThemeProvider>{el}</ThemeProvider></SafeAreaProvider>);
beforeAll(async () => { await act(async () => { await i18n.changeLanguage("en"); }); });
beforeEach(() => jest.clearAllMocks());

it("has the same string keys in both languages", () => {
  const keys = (o: object): string[] => Object.entries(o).flatMap(([k, v]) => (typeof v === "object" ? keys(v as object).map((x) => `${k}.${x}`) : [k]));
  expect(keys(ar).sort()).toEqual(keys(en).sort());
});

it("opens a notification where it belongs and marks it read", async () => {
  await wrap(<Notifications />);
  await fireEvent.press(screen.getByTestId("open-n1"));
  expect(mockMutate).toHaveBeenCalledWith("n1");
  expect(mockPush).toHaveBeenCalledWith("/lab/bookings");
  expect(inboxTarget({ kind: "SOMETHING_NEW", bookingId: null })).toBeNull();
});

it("never presents a declared insurance card as confirmed cover", async () => {
  mockMemberships.current = ok({ memberships: [{ id: "m1", insurerName: "Synthetic Insurer", planName: null, memberNumberLast4: "1234", relationship: "SELF", isPrimary: true, validUntil: null, verificationStatus: "DECLARED", coverage: { displayAsApproved: false, label: "Declared" } }] });
  await wrap(<Insurance />);
  expect(screen.getByText("Not confirmed by the insurer")).toBeTruthy();
});

it("asks before accepting a surgery quotation and sends nothing until confirmed", async () => {
  const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
  mockCase.current = ok({ viewerRole: "patient", case: { id: "c1", journeyStatus: "QUOTED", medicalReadiness: "PENDING", clinicalConsentRecorded: false }, quotations: [{ quotationId: "q1", status: "ISSUED", patientPayableMinor: 100000, currency: "EGP" }] });
  await wrap(<SurgeryCase />);
  await fireEvent.press(screen.getByTestId("accept-q1"));
  expect(mockMutate).not.toHaveBeenCalled();
  const buttons = alert.mock.calls[0][2]!;
  await act(async () => { buttons[1].onPress!(); });
  expect(mockMutate).toHaveBeenCalledWith({ path: "/api/v1/surgical-care/quotations/q1/accept" }, expect.anything());
});

it("puts overdue follow-ups first on home and shows at most three", () => {
  const loop = (id: string, dueAt: string, overdue: boolean) => ({ id, kind: "RESULT", owner: "PATIENT", dueAt, overdue, status: "OPEN", caseId: null });
  expect(topLoops([loop("a", "2027-01-02", false), loop("b", "2027-01-03", true), loop("c", "2027-01-01", false), loop("d", "2027-01-04", false)]).map((l) => l.id)).toEqual(["b", "c", "a"]);
});
