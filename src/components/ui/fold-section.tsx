import { type ReactNode, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";

import { duration } from "@/theme/motion";
import { useTheme } from "@/theme/theme";
import { MIN_TOUCH_TARGET, radius, spacing } from "@/theme/tokens";

import { Icon } from "./icon";
import { Text } from "./text";

// Built once: a builder made during render is rebuilt on every render.
const SHOW = FadeIn.duration(duration.fade);

/**
 * A named block of a list that folds away: a quiet line of text to press,
 * and under it whatever the block holds. Open until it is pressed.
 */
export function FoldSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(true);
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={title}
        accessibilityState={{ expanded: open }}
        accessibilityHint={open ? "Hides the list" : "Shows the list"}
        android_ripple={{ color: colors.pill }}
        onPress={() => setOpen(!open)}
        style={styles.head}
      >
        <Text variant="small" tone="muted" style={styles.title}>
          {title}
        </Text>
        <View style={open ? undefined : styles.folded}>
          <Icon name="expand_more" size={20} color={colors.mutedForeground} />
        </View>
      </Pressable>
      {open ? (
        <Animated.View entering={SHOW} style={styles.body}>
          {children}
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  head: {
    minHeight: MIN_TOUCH_TARGET,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.xs,
    borderRadius: radius.md,
    overflow: "hidden",
  },
  title: { flex: 1, fontSize: 15, lineHeight: 21 },
  folded: { transform: [{ rotate: "-90deg" }] },
  body: { gap: 10, paddingTop: 2 },
});
