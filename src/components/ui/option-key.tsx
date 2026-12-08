import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";

import { useTheme } from "@/theme/theme";
import { radius, spacing } from "@/theme/tokens";

import { Keycap, type KeycapProps } from "./keycap";
import { Text } from "./text";

export type OptionKeyProps = Omit<
  KeycapProps,
  "children" | "accessibilityLabel"
> & {
  title: string;
  subtitle?: string;
  /** Read by a screen reader; the title and subtitle by default. */
  accessibilityLabel?: string;
  /** Before the text: an icon, or an icon in a well. */
  leading?: ReactNode;
  /** After the text. A chosen key shows the Ember point here by itself. */
  trailing?: ReactNode;
};

/**
 * A wide key with a title and a second line: one choice in a list, or one
 * place to go. The chosen one of a set stays down and carries the Ember point.
 */
export function OptionKey({
  title,
  subtitle,
  leading,
  trailing,
  selected,
  disabled,
  accessibilityLabel,
  style,
  ...rest
}: OptionKeyProps) {
  const { colors } = useTheme();
  return (
    <Keycap
      accessibilityLabel={
        accessibilityLabel ?? (subtitle ? `${title}, ${subtitle}` : title)
      }
      radius="island"
      selected={selected}
      disabled={disabled}
      {...rest}
      style={[styles.key, style]}
    >
      {leading}
      <View style={styles.text}>
        <Text
          variant="heading"
          numberOfLines={2}
          tone={disabled ? "muted" : "default"}
          style={styles.title}
        >
          {title}
        </Text>
        {subtitle ? (
          <Text variant="small" tone="muted" numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {trailing ??
        (selected ? (
          <View style={[styles.point, { backgroundColor: colors.ember }]} />
        ) : null)}
    </Keycap>
  );
}

const styles = StyleSheet.create({
  key: {
    minHeight: 60,
    flexDirection: "row",
    justifyContent: "flex-start",
    gap: spacing.md - spacing.xs,
    paddingVertical: spacing.sm,
    paddingHorizontal: 14,
  },
  text: { flex: 1 },
  title: { fontSize: 15, lineHeight: 21 },
  point: { width: 10, height: 10, borderRadius: radius.pill },
});
