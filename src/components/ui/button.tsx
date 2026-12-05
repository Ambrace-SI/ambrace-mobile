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
  ...rest
}: ButtonProps) {
  const { colors } = useTheme();
  const inactive = disabled || busy;

  const background = {
    primary: colors.primary,
    ember: colors.ember,
    secondary: colors.card,
    ghost: "transparent",
    danger: colors.destructive,
  }[variant];
  const foreground = {
    primary: colors.primaryForeground,
    ember: colors.emberForeground,
    secondary: colors.foreground,
    ghost: colors.foreground,
    danger: colors.background,
  }[variant];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: inactive, busy }}
      disabled={inactive}
      {...rest}
      style={({ pressed }) => [
        styles.base,
        compact && styles.compact,
        {
          backgroundColor: background,
          borderColor: variant === "secondary" ? colors.border : "transparent",
          opacity: inactive ? 0.5 : pressed ? 0.85 : 1,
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
    minHeight: 52,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
  },
  compact: {
    minHeight: MIN_TOUCH_TARGET,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
  },
  compactLabel: { fontSize: 15 },
  labelWrap: { flexShrink: 1 },
});
