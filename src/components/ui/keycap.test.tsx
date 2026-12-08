import { fireEvent, render, screen } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { StyleSheet } from "react-native";

import { surfaceStyle } from "@/theme/surfaces";
import { ThemeProvider } from "@/theme/theme";
import { useTierStore } from "@/theme/tier";

import { IconKey } from "./icon-key";
import { Keycap } from "./keycap";
import { StartKey } from "./start-key";
import { Text } from "./text";

jest.mock("expo-haptics", () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: "light" },
}));

function show(node: ReactNode) {
  return render(<ThemeProvider>{node}</ThemeProvider>);
}

function styleOf(label: string) {
  return StyleSheet.flatten(screen.getByLabelText(label).props.style);
}

beforeEach(() => useTierStore.getState().force("full"));

describe("Keycap", () => {
  it("is a named button that reports a press", async () => {
    const onPress = jest.fn();
    await show(
      <Keycap accessibilityLabel="Open menu" onPress={onPress}>
        <Text>Menu</Text>
      </Keycap>,
    );
    const key = screen.getByRole("button", { name: "Open menu" });
    fireEvent.press(key);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("stays down when it is the chosen one", async () => {
    await show(
      <Keycap accessibilityLabel="Light" selected>
        <Text>Light</Text>
      </Keycap>,
    );
    expect(styleOf("Light").boxShadow).toBe(
      surfaceStyle("pressed", "light", "full").boxShadow,
    );
    expect(screen.getByLabelText("Light")).toBeSelected();
  });

  it("cannot be pressed when locked, and looks flat", async () => {
    const onPress = jest.fn();
    await show(
      <Keycap accessibilityLabel="Topic" disabled onPress={onPress}>
        <Text>Topic</Text>
      </Keycap>,
    );
    fireEvent.press(screen.getByLabelText("Topic"));
    expect(onPress).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Topic")).toBeDisabled();
    expect(styleOf("Topic").boxShadow).toBeUndefined();
  });

  it("draws no boxShadow on the lite tier", async () => {
    useTierStore.getState().force("lite");
    await show(
      <Keycap accessibilityLabel="Old phone">
        <Text>Key</Text>
      </Keycap>,
    );
    expect(styleOf("Old phone").boxShadow).toBeUndefined();
    expect(styleOf("Old phone").elevation).toBeGreaterThan(0);
  });

  it("is never smaller than the touch target", async () => {
    await show(<IconKey icon="menu" accessibilityLabel="Menu" size={50} />);
    const style = styleOf("Menu");
    expect(style.minHeight).toBeGreaterThanOrEqual(48);
    expect(style.minWidth).toBeGreaterThanOrEqual(48);
  });
});

describe("StartKey", () => {
  it("starts when ready", async () => {
    const onPress = jest.fn();
    await show(<StartKey accessibilityLabel="Start viva" onPress={onPress} />);
    fireEvent.press(screen.getByRole("button", { name: "Start viva" }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("looks switched off and does nothing before a chapter is chosen", async () => {
    const onPress = jest.fn();
    await show(
      <StartKey
        accessibilityLabel="Start, opens the chapters first"
        disabled
        onPress={onPress}
      />,
    );
    const key = screen.getByLabelText("Start, opens the chapters first");
    fireEvent.press(key);
    expect(onPress).not.toHaveBeenCalled();
    expect(StyleSheet.flatten(key.props.style).boxShadow).toBe(
      surfaceStyle("keyOff", "light", "full").boxShadow,
    );
  });

  it("can look switched off and still answer a press", async () => {
    const onPress = jest.fn();
    await show(
      <StartKey
        accessibilityLabel="Start, opens the subjects first"
        asleep
        onPress={onPress}
      />,
    );
    const key = screen.getByLabelText("Start, opens the subjects first");
    fireEvent.press(key);
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(StyleSheet.flatten(key.props.style).boxShadow).toBe(
      surfaceStyle("keyOff", "light", "full").boxShadow,
    );
  });
});
