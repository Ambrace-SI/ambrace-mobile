import { Pressable, type PressableProps, StyleSheet, View } from "react-native";

import { KEY_TRAVEL, tapHaptic } from "@/theme/motion";
import { KEY_GLOSS, KEY_INK_FOREGROUND, surfaceStyle } from "@/theme/surfaces";
import { useTheme } from "@/theme/theme";
import { useTier } from "@/theme/tier";
import { fonts, radius } from "@/theme/tokens";

import { Text } from "./text";

export type StartKeyProps = Omit<PressableProps, "style" | "children"> & {
  label?: string;
  /** What a screen reader says, e.g. "Start, opens the chapters first". */
  accessibilityLabel: string;
  /** Looks switched off but still answers a press, e.g. to ask for a choice. */
  asleep?: boolean;
};

/**
 * The one black key that starts a viva. It looks switched off until a
 * chapter is chosen, and travels down under the finger when pressed.
 */
export function StartKey({
  label = "Start",
  disabled,
  asleep = false,
  onPress,
  ...rest
}: StartKeyProps) {
  const { scheme, colors } = useTheme();
  const tier = useTier();
  const off = Boolean(disabled) || asleep;
  const gloss = off
    ? scheme === "dark"
      ? KEY_GLOSS.offDark
      : KEY_GLOSS.offLight
    : KEY_GLOSS.on;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled}
      {...rest}
      onPress={(event) => {
        tapHaptic();
        onPress?.(event);
      }}
      style={({ pressed }) => [
        styles.key,
        surfaceStyle(
          off ? "keyOff" : pressed ? "keyInkPressed" : "keyInk",
          scheme,
          tier,
        ),
        pressed && styles.down,
      ]}
    >
      <View
        pointerEvents="none"
        style={[styles.gloss, { experimental_backgroundImage: gloss }]}
      />
      <Text
        maxFontSizeMultiplier={1.3}
        style={[
          styles.label,
          { color: off ? colors.mutedForeground : KEY_INK_FOREGROUND },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  key: {
    height: 58,
    borderRadius: radius.lg,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  down: { transform: [{ translateY: KEY_TRAVEL }] },
  gloss: {
    position: "absolute",
    top: 2,
    left: 12,
    right: 12,
    height: "46%",
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    borderBottomLeftRadius: 40,
    borderBottomRightRadius: 40,
  },
  label: {
    fontFamily: fonts.heading,
    fontSize: 19,
    lineHeight: 24,
    letterSpacing: 0.4,
  },
});
