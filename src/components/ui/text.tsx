import {
  Text as NativeText,
  type TextProps,
  type TextStyle,
} from "react-native";

import { useTheme } from "@/theme/theme";
import { fonts } from "@/theme/tokens";

type Variant = "display" | "title" | "heading" | "body" | "small" | "label";
type Tone = "default" | "muted" | "ember" | "danger" | "success" | "inverse";

const VARIANTS: Record<Variant, TextStyle> = {
  display: { fontFamily: fonts.heading, fontSize: 30, lineHeight: 38 },
  title: { fontFamily: fonts.heading, fontSize: 24, lineHeight: 32 },
  heading: { fontFamily: fonts.bodySemiBold, fontSize: 17, lineHeight: 24 },
  body: { fontFamily: fonts.body, fontSize: 16, lineHeight: 24 },
  small: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20 },
  label: {
    fontFamily: fonts.bodyMedium,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.8,
    textTransform: "uppercase",
  },
};

export type AppTextProps = TextProps & {
  variant?: Variant;
  tone?: Tone;
  center?: boolean;
};

/**
 * All text in the app. Sizes are in scalable units, so the phone's font-size
 * setting is respected; scaling is capped where a layout would break.
 */
export function Text({
  variant = "body",
  tone = "default",
  center,
  style,
  ...rest
}: AppTextProps) {
  const { colors } = useTheme();
  const color = {
    default: colors.foreground,
    muted: colors.mutedForeground,
    ember: colors.emberText,
    danger: colors.destructive,
    success: colors.success,
    inverse: colors.primaryForeground,
  }[tone];

  return (
    <NativeText
      maxFontSizeMultiplier={1.6}
      accessibilityRole={
        variant === "display" || variant === "title"
          ? "header"
          : rest.accessibilityRole
      }
      {...rest}
      style={[
        VARIANTS[variant],
        { color },
        center && { textAlign: "center" },
        style,
      ]}
    />
  );
}
