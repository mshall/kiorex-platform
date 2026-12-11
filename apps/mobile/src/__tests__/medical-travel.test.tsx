import type { ReactElement } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { Linking } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import i18n from "@/i18n";
import { ThemeProvider } from "@/theme";
import type { TravelTrip } from "@/modules/medical-travel/api";
import en from "@/i18n/locales/en.json";
import ar from "@/i18n/locales/ar.json";
import MedicalTravel from "../../app/(tabs)/(more)/medical-travel";

const mockTrips = { current: { data: [] as TravelTrip[], isLoading: false, error: null as unknown, refetch: jest.fn() } };
jest.mock("@/modules/medical-travel/api", () => ({ useMyTrips: () => mockTrips.current }));
jest.mock("@/components/feature", () => ({ RequireAuth: ({ children }: { children: ReactElement }) => children }));

const wrap = () => render(<SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 800 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}><ThemeProvider><MedicalTravel /></ThemeProvider></SafeAreaProvider>);

it("shows the responsible company and the itinerary, and calls the company", async () => {
  await act(async () => { await i18n.changeLanguage("en"); });
  const open = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
  mockTrips.current.data = [{ id: "t1", reference: "TRP-1", status: "CONFIRMED", responsibleAgency: { nameEn: "Synthetic Travel", nameAr: "رحلات", supportContact: "+200" }, itinerary: [{ id: "i1", title: "Airport pickup", status: "PLANNED", startsAt: "2027-03-01T09:00:00Z", location: null, atRisk: true }] }];
  await wrap();
  expect(screen.getByText("Arranged by Synthetic Travel")).toBeTruthy();
  expect(screen.getByText(/Airport pickup/)).toBeTruthy();
  await fireEvent.press(screen.getByTestId("trip-call-t1"));
  expect(open).toHaveBeenCalledWith("tel:+200");
});

it("says so when there is no trip, and has the same keys in both languages", async () => {
  mockTrips.current.data = [];
  await wrap();
  expect(screen.getByTestId("medical-travel-empty")).toBeTruthy();
  const keys = (o: object): string[] => Object.entries(o).flatMap(([k, v]) => (typeof v === "object" ? keys(v as object).map((x) => `${k}.${x}`) : [k]));
  expect(keys((ar as any).medicalTravel).sort()).toEqual(keys((en as any).medicalTravel).sort());
});
