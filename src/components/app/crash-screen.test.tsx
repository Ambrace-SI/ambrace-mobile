import { fireEvent, render, screen } from "@testing-library/react-native";

import { track } from "@/lib/analytics/events";
import { captureError } from "@/lib/analytics/posthog";
import { ThemeProvider } from "@/theme/theme";

import { CrashScreen } from "./crash-screen";

jest.mock("@/lib/analytics/posthog", () => ({ captureError: jest.fn() }));
jest.mock("@/lib/analytics/events", () => ({ track: jest.fn() }));
jest.mock("expo-router", () => ({
  useSegments: () => ["(app)", "report", "[id]"],
}));
jest.mock("react-native-safe-area-context", () => {
  const { View } = jest.requireActual("react-native");
  return {
    SafeAreaView: View,
    useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
  };
});
jest.mock("expo-haptics", () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: "light" },
}));

test("a screen that failed to draw is reported once, with its stack, and the student can retry", async () => {
  const error = new TypeError("Cannot read properties of undefined");
  const retry = jest.fn(() => Promise.resolve());

  await render(
    <ThemeProvider>
      <CrashScreen error={error} retry={retry} />
    </ThemeProvider>,
  );

  // The error itself, so the report carries its stack; never its text as a property.
  expect(captureError).toHaveBeenCalledTimes(1);
  expect(captureError).toHaveBeenCalledWith(error, {
    handled_by: "screen",
    screen: "/(app)/report/[id]",
  });
  expect(track).toHaveBeenCalledWith("app_crashed", {
    error_name: "TypeError",
  });

  await fireEvent.press(screen.getByRole("button", { name: "Try again" }));
  expect(retry).toHaveBeenCalled();
});
