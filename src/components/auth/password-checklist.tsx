import { StyleSheet, View } from "react-native";

import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { PASSWORD_RULES } from "@/lib/auth/password";
import { useTheme } from "@/theme/theme";
import { spacing } from "@/theme/tokens";

/** Each password rule, ticked as the student meets it, so nothing is a surprise on submit. */
export function PasswordChecklist({ password }: { password: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.grid}>
      {PASSWORD_RULES.map((rule) => {
        const met = rule.passes(password);
        return (
          <View
            key={rule.id}
            style={styles.rule}
            accessible
            accessibilityLabel={`${rule.label}: ${met ? "met" : "not met yet"}`}
          >
            {met ? (
              <Icon
                name="check_circle_filled"
                size={18}
                color={colors.success}
              />
            ) : (
              <View
                style={[styles.ring, { borderColor: colors.mutedForeground }]}
              />
            )}
            <Text variant="small" tone={met ? "default" : "muted"}>
              {rule.label}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", rowGap: spacing.sm },
  rule: {
    width: "50%",
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  ring: { width: 14, height: 14, margin: 2, borderRadius: 7, borderWidth: 1.5 },
});
