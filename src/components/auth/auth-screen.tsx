import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";

import { OrbMark } from "@/components/app/orb-mark";
import { PrivacyPolicyLink } from "@/components/app/privacy-policy-link";
import { Screen } from "@/components/ui/screen";
import { Text } from "@/components/ui/text";
import { useTheme } from "@/theme/theme";
import { fonts, spacing } from "@/theme/tokens";

/** The frame around sign-in, sign-up and password reset. */
export function AuthScreen({
  title,
  description,
  children,
  footer,
}: {
  title: string;
  description: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <Screen ground footer={footer}>
      <View style={styles.brand}>
        <OrbMark
          size={72}
          color={colors.foreground}
          quiet={colors.mutedForeground}
          surface={colors.ground}
        />
        <Text variant="heading">Ambrace</Text>
      </View>
      <View style={styles.heading}>
        <Text accessibilityRole="header" style={styles.title}>
          {title}
        </Text>
        <Text tone="muted">{description}</Text>
      </View>
      <View style={styles.form}>{children}</View>
      <View style={styles.legal}>
        <PrivacyPolicyLink />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  brand: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    marginTop: spacing.lg,
    marginLeft: -6,
  },
  heading: {
    gap: spacing.xs,
    marginTop: spacing.md,
    paddingHorizontal: spacing.xs,
  },
  title: { fontFamily: fonts.headingLight, fontSize: 30, lineHeight: 38 },
  form: { gap: spacing.md, marginTop: spacing.md },
  legal: { marginTop: spacing.lg },
});
