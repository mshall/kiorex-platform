import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { ApiError } from "@/api/errors";
import i18n from "@/i18n";
import { ThemeProvider } from "@/theme";
import Family from "../../app/(tabs)/(more)/settings/family";

let mockError: unknown;
jest.mock("@/api/hooks", () => ({
  useFamily: () => ({ data: [] }),
  useAddFamily: () => ({ mutate: (_b: unknown, o: { onError: (e: unknown) => void }) => o.onError(mockError) }),
  useRemoveFamily: () => ({ mutate: jest.fn() }),
}));
jest.mock("@/hooks/useFeature", () => ({ useFeature: () => ({ enabled: true }) }));
jest.mock("@/components/feature", () => ({ RequireAuth: ({ children }: { children: unknown }) => children }));

it.each([["PERSON_NAME_INVALID", "Enter the person's real name."], ["INVALID_DOB", "Check the date of birth."]])("shows %s next to the form and keeps it open", async (code, text) => {
  await act(async () => { await i18n.changeLanguage("en"); });
  mockError = new ApiError(400, code, "m");
  await render(<SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 800 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}><ThemeProvider><Family /></ThemeProvider></SafeAreaProvider>);
  await fireEvent.press(screen.getByTestId("add-family"));
  await fireEvent.changeText(screen.getByTestId("family-name"), "Test Person");
  await fireEvent.changeText(screen.getByTestId("family-dob"), "2018-04-02");
  await fireEvent.press(screen.getByTestId("save-family"));
  expect(screen.getByText(text)).toBeTruthy();
  expect(screen.getByTestId("family-name")).toBeTruthy();
});
