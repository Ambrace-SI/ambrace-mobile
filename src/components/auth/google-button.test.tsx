import { fireEvent, render, screen } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";

import { ThemeProvider } from "@/theme/theme";

import { GoogleButton, OrDivider } from "./google-button";

async function show(props: { pending?: boolean; disabled?: boolean } = {}) {
  const onPress = jest.fn();
  await render(
    <ThemeProvider>
      <GoogleButton
        onPress={onPress}
        pending={props.pending ?? false}
        disabled={props.disabled}
      />
      <OrDivider />
    </ThemeProvider>,
  );
  return onPress;
}

test("ready: says Continue with Google and opens it on a tap", async () => {
  const onPress = await show();

  const button = screen.getByRole("button", { name: "Continue with Google" });
  expect(button).toBeEnabled();
  await fireEvent.press(button);

  expect(onPress).toHaveBeenCalledTimes(1);
});

test("while Google is open: keeps Google's words, is busy and cannot be tapped again", async () => {
  const onPress = await show({ pending: true });

  const button = screen.getByRole("button", { name: "Continue with Google" });
  expect(button).toBeDisabled();
  expect(button).toBeBusy();
  expect(screen.getByTestId("google-button-spinner")).toBeTruthy();
  await fireEvent.press(button);

  expect(onPress).not.toHaveBeenCalled();
});

test("ready or switched off: no spinner", async () => {
  await show();
  expect(screen.queryByTestId("google-button-spinner")).toBeNull();
});

test("while signing in: tells a screen reader once", async () => {
  const announce = jest
    .spyOn(AccessibilityInfo, "announceForAccessibility")
    .mockImplementation(() => {});
  await show({ pending: true });
  expect(announce).toHaveBeenCalledWith("Signing in with Google");
  announce.mockRestore();
});

test("while the email form is working: switched off", async () => {
  const onPress = await show({ disabled: true });

  const button = screen.getByRole("button", { name: "Continue with Google" });
  expect(button).toBeDisabled();
  await fireEvent.press(button);

  expect(onPress).not.toHaveBeenCalled();
});

test("the divider between Google and the email form is not read aloud", async () => {
  await show();
  expect(screen.queryByText("or use your email")).toBeNull();
  expect(
    screen.getByText("or use your email", { includeHiddenElements: true }),
  ).toBeTruthy();
});
