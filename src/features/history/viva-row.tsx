import { Pressable, StyleSheet, View } from "react-native";

import { Icon } from "@/components/ui/icon";
import { Surface } from "@/components/ui/surface";
import { Text } from "@/components/ui/text";
import type { VivaRow as Row } from "@/lib/history/describe";
import { tapHaptic } from "@/theme/motion";
import { useTheme } from "@/theme/theme";
import { MIN_TOUCH_TARGET, spacing } from "@/theme/tokens";

/** How long a row is held before its actions open. */
const HOLD_MS = 500;

/**
 * One viva inside a section's tray: flat, so the tray's one shadow serves
 * every row. Pressing opens the report; the "more" key, or holding the row,
 * opens what can be done with it. There is no score here.
 */
export function VivaRow({
  row,
  onOpen,
  onMore,
}: {
  row: Row;
  onOpen: () => void;
  onMore: () => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${row.title}, ${row.detail}`}
        accessibilityHint={row.hasReport ? "Opens the report" : undefined}
        android_ripple={{ color: colors.pill }}
        delayLongPress={HOLD_MS}
        onPress={onOpen}
        onLongPress={() => {
          tapHaptic();
          onMore();
        }}
        style={styles.main}
      >
        <Surface look="sunkenSmall" radius="md" style={styles.well}>
          <Icon
            name={row.hasReport ? "assignment" : "history"}
            size={21}
            color={row.hasReport ? colors.foreground : colors.mutedForeground}
          />
        </Surface>
        <View style={styles.text}>
          <Text variant="heading" numberOfLines={2} style={styles.title}>
            {row.title}
          </Text>
          <View style={styles.second}>
            <Text variant="small" tone="muted">
              {row.date}
            </Text>
            {row.tag ? (
              <Surface look="sunkenSmall" radius="pill" style={styles.tag}>
                <Text variant="label" tone="muted" style={styles.tagText}>
                  {row.tag}
                </Text>
              </Surface>
            ) : null}
          </View>
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`More options for ${row.title}`}
        android_ripple={{ color: colors.pill, borderless: true, radius: 22 }}
        onPress={onMore}
        style={styles.more}
      >
        <Icon name="more_vert" size={22} color={colors.mutedForeground} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "stretch" },
  main: {
    flex: 1,
    minHeight: 72,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md - spacing.xs,
    paddingVertical: spacing.sm + 4,
    paddingLeft: spacing.md - spacing.xs,
  },
  well: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  text: { flex: 1, gap: 2 },
  title: { fontSize: 15, lineHeight: 21 },
  second: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: spacing.sm,
  },
  tag: { paddingHorizontal: spacing.sm, paddingVertical: 2 },
  tagText: { fontSize: 11, lineHeight: 14 },
  more: {
    width: MIN_TOUCH_TARGET + spacing.xs,
    minHeight: MIN_TOUCH_TARGET,
    alignItems: "center",
    justifyContent: "center",
  },
});
