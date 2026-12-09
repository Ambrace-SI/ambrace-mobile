import { StyleSheet, View } from "react-native";

import { Icon } from "@/components/ui/icon";
import { Keycap } from "@/components/ui/keycap";
import { StartKey } from "@/components/ui/start-key";
import { Text } from "@/components/ui/text";
import { useTheme } from "@/theme/theme";
import { fonts, radius, spacing } from "@/theme/tokens";

import type { DockKey, Step } from "./home-view";

/** The labels sit in fixed keys, so they stop growing here. */
const MAX_TEXT_SCALE = 1.3;

/** One glass key of the dock: what it is for, and what is chosen. */
export function Island({
  dockKey,
  onPress,
}: {
  dockKey: DockKey;
  onPress?: () => void;
}) {
  const { colors } = useTheme();
  const { label, icon, value, state } = dockKey;
  const quiet = state !== "chosen";
  return (
    <Keycap
      accessibilityLabel={`${label}: ${value}`}
      look="glass"
      pressedLook="glassLocked"
      lockedLook="glassLocked"
      radius="island"
      disabled={state === "locked"}
      onPress={onPress}
      style={styles.island}
    >
      <View style={styles.head}>
        <Icon
          name={icon}
          size={16}
          color={quiet ? colors.mutedForeground : colors.foreground}
        />
        <Text
          variant="label"
          tone="muted"
          numberOfLines={1}
          maxFontSizeMultiplier={MAX_TEXT_SCALE}
          style={styles.label}
        >
          {label}
        </Text>
      </View>
      <Text
        numberOfLines={2}
        maxFontSizeMultiplier={MAX_TEXT_SCALE}
        tone={quiet ? "muted" : "default"}
        style={[styles.value, !quiet && styles.chosen]}
      >
        {value}
      </Text>
      {state === "next" ? (
        <View style={[styles.next, { backgroundColor: colors.ember }]} />
      ) : null}
    </Keycap>
  );
}

/**
 * The bottom of Home, under the thumb: Subject, Chapter and Topic unlock in
 * order, and the Start key wakes once a chapter is chosen. Pressed before
 * then, it opens the step still missing.
 */
export function SelectionDock({
  keys,
  onKey,
  canStart,
  startLabel,
  onStart,
}: {
  keys: DockKey[];
  onKey: (step: Step) => void;
  canStart: boolean;
  startLabel: string;
  onStart: () => void;
}) {
  return (
    <View style={styles.dock}>
      <View style={styles.islands}>
        {keys.map((key) => (
          <Island
            key={key.step}
            dockKey={key}
            onPress={() => onKey(key.step)}
          />
        ))}
      </View>
      <StartKey
        accessibilityLabel={startLabel}
        asleep={!canStart}
        onPress={onStart}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  dock: { gap: 10 },
  islands: { flexDirection: "row", gap: 10 },
  island: {
    flex: 1,
    minHeight: 84,
    padding: 10,
    gap: spacing.xs,
    alignItems: "stretch",
    justifyContent: "space-between",
  },
  head: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  label: { flex: 1, fontSize: 11, lineHeight: 14 },
  value: { fontSize: 13.5, lineHeight: 17 },
  chosen: { fontFamily: fonts.bodySemiBold },
  next: {
    position: "absolute",
    top: 11,
    right: 11,
    width: 8,
    height: 8,
    borderRadius: radius.pill,
  },
});
