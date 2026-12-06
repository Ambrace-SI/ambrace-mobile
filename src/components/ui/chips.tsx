import { Pressable, StyleSheet, View } from "react-native";

import { useTheme } from "@/theme/theme";
import { fonts, MIN_TOUCH_TARGET, radius, spacing } from "@/theme/tokens";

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
            <Pressable
              key={String(option.value)}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              accessibilityLabel={option.label}
              onPress={() =>
                onChange(selected && clearable ? null : option.value)
              }
              style={({ pressed }) => [
                styles.chip,
                large && styles.large,
                {
                  flexBasis: `${100 / columns - 3}%`,
                  backgroundColor: selected ? colors.primary : colors.muted,
                  opacity: pressed ? 0.85 : 1,
                },
              ]}
            >
              <Text
                variant="heading"
                style={{
                  color: selected
                    ? colors.primaryForeground
                    : colors.foreground,
                }}
              >
                {option.label}
              </Text>
            </Pressable>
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
    paddingHorizontal: spacing.sm,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  large: { minHeight: 72, borderRadius: radius.lg },
});
