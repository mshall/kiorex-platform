import { fireEvent, render, screen } from "@testing-library/react-native";
import { CrashScreen } from "@/components/CrashScreen";

const mockReplace = jest.fn();
jest.mock("expo-router", () => ({ router: { replace: (...a: unknown[]) => mockReplace(...a) } }));

it("offers retry and home, and never shows the error text", async () => {
  const retry = jest.fn();
  await render(<CrashScreen error={new Error("secret detail")} retry={retry} />);
  expect(screen.queryByText(/secret detail/)).toBeNull();
  await fireEvent.press(screen.getByTestId("crash-retry"));
  await fireEvent.press(screen.getByTestId("crash-home"));
  expect(mockReplace).toHaveBeenCalledWith("/");
  expect(retry).toHaveBeenCalledTimes(2);
});
