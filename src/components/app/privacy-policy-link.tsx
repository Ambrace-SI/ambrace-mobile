import { Linking, Pressable, StyleSheet } from "react-native";

import { Text } from "@/components/ui/text";
import { MIN_TOUCH_TARGET } from "@/theme/tokens";

/** The same page as the store listing's privacy policy, for dev and prod. */
export const PRIVACY_POLICY_URL = "https://ambrace.in/privacy";

export function openPrivacyPolicy(): void {
  void Linking.openURL(PRIVACY_POLICY_URL).catch(() => undefined);
}

/**
 * A quiet "Privacy policy" link that opens the policy in the browser. Play
 * asks for the policy inside the app, not only on the store listing.
 */
export function PrivacyPolicyLink() {
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityHint="Opens in your browser"
      onPress={openPrivacyPolicy}
      style={styles.target}
    >
      <Text variant="small" tone="muted" style={styles.text}>
        Privacy policy
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  target: {
    minHeight: MIN_TOUCH_TARGET,
    alignSelf: "center",
    justifyContent: "center",
    paddingHorizontal: 12,
  },
  text: { textDecorationLine: "underline" },
});
