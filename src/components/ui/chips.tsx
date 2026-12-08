import { StyleSheet, View } from "react-native";

import { KEY_INK_FOREGROUND } from "@/theme/surfaces";
import { useTheme } from "@/theme/theme";
import { fonts, MIN_TOUCH_TARGET, radius, spacing } from "@/theme/tokens";

import { Keycap } from "./keycap";
import { Text } from "./text";

type ChoiceChipsProps<Value extends string | number> = {
  legend: string;
  options: readonly { value: Value; label: string }[];
  value: Value | null;
  onChange: (value: Value | null) => void;
  /** When true, pressing the chosen chip again clears it. */
  clearable?: boolean;
  columns?: number;
  /**
   * Big tiles for a screen that asks only this question; the screen's own
   * heading is the legend, so it is not drawn twice.
   */
  large?: boolean;
  error?: string | null;
  hint?: string;
};

/** One choice from a short list, shown all at once so nothing is hidden in a menu. */
export function ChoiceChips<Value extends string | number>({
  legend,
  options,
  value,
  onChange,
  clearable = false,
  columns = 4,
  large = false,
  error,
  hint,
}: ChoiceChipsProps<Value>) {
  const { colors } = useTheme();
  return (
    <View
      style={styles.group}
      accessibilityRole="radiogroup"
      accessibilityLabel={legend}
    >
      {large ? null : (
        <Text variant="small" style={styles.legend}>
          {legend}
        </Text>
      )}
      <View style={styles.grid}>
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <Keycap
              key={String(option.value)}
              accessibilityRole="radio"
              accessibilityLabel={option.label}
              selected={selected}
              // The chosen one is the Ink key, so it reads at a glance.
              pressedLook={selected ? "keyInk" : "pressed"}
              radius={large ? "island" : "key"}
              haptic
              onPress={() =>
                onChange(selected && clearable ? null : option.value)
              }
              style={[
                styles.chip,
                large && styles.large,
                { flexBasis: `${100 / columns - 3}%` },
              ]}
            >
              <Text
                variant="heading"
                style={selected && { color: KEY_INK_FOREGROUND }}
              >
                {option.label}
              </Text>
              {selected ? (
                <View
                  style={[styles.point, { backgroundColor: colors.ember }]}
                />
              ) : null}
            </Keycap>
          );
        })}
      </View>
      {error ? (
        <Text variant="small" tone="danger" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : hint ? (
        <Text variant="small" tone="muted">
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: spacing.sm },
  legend: { fontFamily: fonts.bodyMedium },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  chip: {
    flexGrow: 1,
    minHeight: MIN_TOUCH_TARGET,
    flexDirection: "row",
    gap: spacing.sm,
    paddingHorizontal: spacing.sm,
  },
  large: { minHeight: 72 },
  point: { width: 8, height: 8, borderRadius: radius.pill },
});
