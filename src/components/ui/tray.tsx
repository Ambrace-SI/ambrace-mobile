import { Children, type ReactNode } from "react";
import {
  Pressable,
  type PressableProps,
  StyleSheet,
  View,
  type ViewProps,
} from "react-native";

import { useTheme } from "@/theme/theme";
import { MIN_TOUCH_TARGET, radius, spacing } from "@/theme/tokens";

import { Surface } from "./surface";
import { Text } from "./text";

/**
 * A raised group of rows with hairlines between them: one shadow for the
 * whole group, not one per row, so long lists stay cheap to draw.
 */
export function Tray({ children, ...rest }: ViewProps) {
  const { colors } = useTheme();
  const rows = Children.toArray(children);
  return (
    <Surface look="raisedSmall" radius="island" {...rest}>
      {/* Clipped inside the surface, so the shadow outside it is kept. */}
      <View style={styles.clip}>
        {rows.map((row, index) => (
          <View key={index}>
            {index > 0 ? (
              <View
                style={[styles.rule, { backgroundColor: colors.hairline }]}
              />
            ) : null}
            {row}
          </View>
        ))}
      </View>
    </Surface>
  );
}

export type RowProps = Omit<PressableProps, "style" | "children"> & {
  title: string;
  subtitle?: string;
  /** Before the text: usually an icon in a small well. */
  leading?: ReactNode;
  /** After the text: a chevron, a tag, or a "more" key. */
  trailing?: ReactNode;
};

/** One flat row inside a `Tray`. Without `onPress` it is plain content. */
export function Row({
  title,
  subtitle,
  leading,
  trailing,
  onPress,
  ...rest
}: RowProps) {
  const { colors } = useTheme();
  const content = (
    <>
      {leading}
      <View style={styles.text}>
        <Text variant="heading" style={styles.title} numberOfLines={2}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="small" tone="muted" numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {trailing}
    </>
  );

  if (!onPress) return <View style={styles.row}>{content}</View>;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={subtitle ? `${title}, ${subtitle}` : title}
      {...rest}
      onPress={onPress}
      android_ripple={{ color: colors.pill }}
      style={styles.row}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // One less than the tray's corner, to sit inside its 1-point edge.
  clip: { borderRadius: radius.island - 1, overflow: "hidden" },
  rule: {
    height: StyleSheet.hairlineWidth,
    marginHorizontal: spacing.md - spacing.xs,
  },
  row: {
    minHeight: MIN_TOUCH_TARGET + spacing.md,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md - spacing.xs,
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.md - spacing.xs,
  },
  text: { flex: 1 },
  title: { fontSize: 15, lineHeight: 21 },
});
