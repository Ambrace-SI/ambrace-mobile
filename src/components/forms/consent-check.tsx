import { Pressable, StyleSheet, View } from "react-native";

import { PrivacyPolicyLink } from "@/components/app/privacy-policy-link";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { useTheme } from "@/theme/theme";
import { MIN_TOUCH_TARGET, spacing } from "@/theme/tokens";
import { type AccountType, isEducator } from "@/types/profile";

export const CONSENT_MISSING = "Tick the box to continue.";

const STATEMENT = {
  student:
    "I'm 18 or older, or my parent or guardian agrees to me using Ambrace. I agree to the Privacy policy.",
  educator: "I'm 18 or older, and I agree to the Privacy policy.",
};

/**
 * The one box everybody ticks before Ambrace keeps their details. It always
 * starts empty: consent has to be given, not left in place. The words match
 * the webapp's and are versioned (CONSENT_VERSION in types/profile.ts): a
 * change people must agree to again needs a new version there and in the
 * backend.
 */
export function ConsentCheck({
  accountType,
  checked,
  onChange,
  error,
}: {
  accountType: AccountType;
  checked: boolean;
  onChange: (checked: boolean) => void;
  error?: string | null;
}) {
  const { colors } = useTheme();
  const statement = isEducator(accountType)
    ? STATEMENT.educator
    : STATEMENT.student;
  return (
    <View style={styles.block}>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked }}
        accessibilityLabel={statement}
        onPress={() => onChange(!checked)}
        style={styles.row}
      >
        <View
          style={[
            styles.box,
            {
              borderColor: error
                ? colors.destructive
                : checked
                  ? colors.primary
                  : colors.mutedForeground,
              backgroundColor: checked ? colors.primary : "transparent",
            },
          ]}
        >
          {checked ? (
            <Icon name="check" size={18} color={colors.primaryForeground} />
          ) : null}
        </View>
        <Text style={styles.statement}>{statement}</Text>
      </Pressable>
      {error ? (
        <Text variant="small" tone="danger" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
      <PrivacyPolicyLink />
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: spacing.sm },
  row: {
    minHeight: MIN_TOUCH_TARGET,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.sm,
    paddingVertical: spacing.sm,
  },
  box: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  statement: { flex: 1 },
});
