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

import { KEY_TRAVEL, tapHaptic } from "@/theme/motion";
import {
  KEY_INK_FOREGROUND,
  type SurfaceLook,
  surfaceStyle,
} from "@/theme/surfaces";
import { useTheme } from "@/theme/theme";
import { useTier } from "@/theme/tier";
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

/**
 * A key with a word on it. The main action of a screen is the Ink key (both
 * `primary` and `ember` draw it: Ember is kept for the mark's point, not for
 * fills); `secondary` is a raised key cut from the page; `ghost` is bare text.
 */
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
  const tier = useTier();
  const inactive = disabled || busy;
  const { onPress, ...others } = rest;
  const ink = variant === "primary" || variant === "ember";
  // A key that cannot be pressed looks switched off; one that is busy stays lit.
  const off = Boolean(disabled) && !busy;

  const look = (pressed: boolean): SurfaceLook | null => {
    if (ink) return off ? "keyOff" : pressed ? "keyInkPressed" : "keyInk";
    if (variant === "secondary")
      return off ? "flat" : pressed ? "pressed" : "raisedSmall";
    return null;
  };
  const foreground = ink
    ? off
      ? colors.mutedForeground
      : KEY_INK_FOREGROUND
    : variant === "danger"
      ? colors.background
      : variant === "ghost" && tone === "danger"
        ? colors.destructive
        : off
          ? colors.mutedForeground
          : colors.foreground;

  return (
    <Pressable
      accessibilityRole="button"
      // Named outright, so a screen reader never reads an icon's glyph.
      accessibilityLabel={busy && busyLabel ? busyLabel : label}
      accessibilityState={{ disabled: inactive, busy }}
      disabled={inactive}
      {...others}
      onPress={(event) => {
        // A light tap under the finger for the actions that matter.
        if (ink) tapHaptic();
        onPress?.(event);
      }}
      style={({ pressed }) => {
        const surface = look(pressed);
        return [
          styles.base,
          compact && styles.compact,
          surface ? surfaceStyle(surface, scheme, tier) : null,
          variant === "danger" && { backgroundColor: colors.destructive },
          ink && pressed && styles.down,
          // Keys without a look of their own dim instead.
          !surface && { opacity: inactive ? 0.45 : pressed ? 0.6 : 1 },
          style,
        ];
      }}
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
    borderRadius: radius.lg,
    borderCurve: "continuous",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
  },
  compact: {
    minHeight: MIN_TOUCH_TARGET,
    paddingHorizontal: spacing.md + 4,
    borderRadius: radius.key,
  },
  down: { transform: [{ translateY: KEY_TRAVEL }] },
  compactLabel: { fontSize: 15 },
  labelWrap: { flexShrink: 1 },
});
