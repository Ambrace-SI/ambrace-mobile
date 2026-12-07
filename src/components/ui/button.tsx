import * as Haptics from "expo-haptics";
import type { ReactNode } from "react";
import {
  ActivityIndicator,
  Pressable,
  type PressableProps,
  StyleSheet,
  type StyleProp,
  View,
  type ViewStyle,
} from "react-native";

import { useTheme } from "@/theme/theme";
import { MIN_TOUCH_TARGET, radius, spacing } from "@/theme/tokens";

import { Text } from "./text";

type Variant = "primary" | "ember" | "secondary" | "ghost" | "danger";

export type ButtonProps = Omit<PressableProps, "children" | "style"> & {
  label: string;
  /** Shown instead of the label while `busy`, e.g. "Signing in…". */
  busyLabel?: string;
  busy?: boolean;
  variant?: Variant;
  icon?: ReactNode;
  style?: StyleProp<ViewStyle>;
  compact?: boolean;
  /** A quiet button whose action removes or ends something. */
  tone?: "danger";
};

export function Button({
  label,
  busyLabel,
  busy = false,
  variant = "primary",
  icon,
  disabled,
  style,
  compact,
  tone,
  ...rest
}: ButtonProps) {
  const { colors, scheme } = useTheme();
  const inactive = disabled || busy;
  const { onPress, ...others } = rest;

  // Filled buttons are the main action of a screen; the rest stay quiet.
  const background = {
    primary: colors.primary,
    ember: colors.ember,
    secondary: colors.muted,
    ghost: "transparent",
    danger: colors.destructive,
  }[variant];
  const foreground = {
    primary: colors.primaryForeground,
    ember: colors.emberForeground,
    secondary: colors.foreground,
    ghost: tone === "danger" ? colors.destructive : colors.foreground,
    danger: colors.background,
  }[variant];

  return (
    <Pressable
      accessibilityRole="button"
      // Named outright, so a screen reader never reads an icon's glyph.
      accessibilityLabel={busy && busyLabel ? busyLabel : label}
      accessibilityState={{ disabled: inactive, busy }}
      disabled={inactive}
      {...others}
      android_ripple={{
        color:
          scheme === "dark" && variant !== "primary" && variant !== "ember"
            ? "rgba(255,255,255,0.14)"
            : "rgba(11,11,16,0.14)",
      }}
      onPress={(event) => {
        // A light tap under the finger for the actions that matter. Phones
        // with touch feedback switched off stay silent.
        if (variant === "primary" || variant === "ember")
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(
            () => {},
          );
        onPress?.(event);
      }}
      style={({ pressed }) => [
        styles.base,
        compact && styles.compact,
        {
          backgroundColor: background,
          opacity: inactive ? 0.45 : pressed ? 0.92 : 1,
        },
        style,
      ]}
    >
      {busy ? <ActivityIndicator color={foreground} size="small" /> : icon}
      <View style={styles.labelWrap}>
        <Text
          variant="heading"
          numberOfLines={1}
          style={[{ color: foreground }, compact && styles.compactLabel]}
        >
          {busy && busyLabel ? busyLabel : label}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 56,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    // Keeps the press ripple inside the rounded shape.
    overflow: "hidden",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
  },
  compact: {
    minHeight: MIN_TOUCH_TARGET,
    paddingHorizontal: spacing.md + 4,
  },
  compactLabel: { fontSize: 15 },
  labelWrap: { flexShrink: 1 },
});
