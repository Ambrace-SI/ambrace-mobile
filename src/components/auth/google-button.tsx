import { useEffect } from "react";
import {
  AccessibilityInfo,
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import Svg, { Path } from "react-native-svg";

import { Text } from "@/components/ui/text";
import { useTheme } from "@/theme/theme";
import { radius, spacing } from "@/theme/tokens";

/**
 * Google's dark button colours, from its sign-in branding guidelines
 * (https://developers.google.com/identity/branding-guidelines): the sign-in
 * screens are always Ink, so the dark button is the one that belongs.
 */
const GOOGLE_DARK = {
  fill: "#131314",
  stroke: "#8E918F",
  text: "#E3E3E3",
} as const;

/** Google's "G", in its own colours, as the guidelines require. */
function GoogleMark({ size = 20 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48" accessible={false}>
      <Path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <Path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <Path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <Path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </Svg>
  );
}

/**
 * "Continue with Google", first on the sign-in and sign-up screens: most
 * students already have a school or family Google account, and one tap
 * beats typing an email and inventing a password.
 *
 * Google's rules keep the "G" and the approved words on the button at all
 * times, so while sign-in runs the button keeps them, adds a small spinner at
 * its end, cannot be pressed again, and tells a screen reader it is busy.
 * The spinner matters most after Google's sheet closes: Ambrace still checks
 * the account with the server, which can take a few seconds on a cold start.
 */
export function GoogleButton({
  onPress,
  pending,
  disabled,
}: {
  onPress: () => void;
  pending: boolean;
  disabled?: boolean;
}) {
  const inactive = pending || Boolean(disabled);
  const label = "Continue with Google";
  useEffect(() => {
    if (pending) AccessibilityInfo.announceForAccessibility(SIGNING_IN);
  }, [pending]);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: inactive, busy: pending }}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        // Google's disabled look is 38% opacity. While signing in the
        // button stays bright so the spinner is easy to see.
        { opacity: disabled && !pending ? 0.38 : pressed ? 0.8 : 1 },
      ]}
    >
      <GoogleMark />
      <Text style={styles.label}>{label}</Text>
      {pending ? (
        <ActivityIndicator
          testID="google-button-spinner"
          color={GOOGLE_DARK.text}
          size="small"
          style={styles.spinner}
        />
      ) : null}
    </Pressable>
  );
}

/** Read out when sign-in starts, since the button's words stay the same. */
const SIGNING_IN = "Signing in with Google";

/** The line between the Google button and the email form. */
export function OrDivider({ label = "or use your email" }: { label?: string }) {
  const { colors } = useTheme();
  return (
    <View
      style={styles.divider}
      accessibilityRole="none"
      importantForAccessibility="no-hide-descendants"
    >
      <View style={[styles.rule, { backgroundColor: colors.border }]} />
      <Text variant="small" tone="muted">
        {label}
      </Text>
      <View style={[styles.rule, { backgroundColor: colors.border }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 56,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.lg,
    borderCurve: "continuous",
    borderWidth: 1,
    borderColor: GOOGLE_DARK.stroke,
    backgroundColor: GOOGLE_DARK.fill,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm + 4,
  },
  label: {
    color: GOOGLE_DARK.text,
    // Google asks for Roboto Medium, which is Android's own medium face.
    fontFamily: Platform.select({
      android: "sans-serif-medium",
      default: undefined,
    }),
    fontWeight: Platform.OS === "android" ? undefined : "500",
    fontSize: 14,
    lineHeight: 20,
    flexShrink: 1,
    textAlign: "center",
  },
  // Pinned to the end so the "G" and the words never move when it appears.
  spinner: { position: "absolute", right: spacing.lg },
  divider: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  rule: { flex: 1, height: StyleSheet.hairlineWidth },
});
