import type { ReactNode } from "react";
import { Image, StyleSheet, View } from "react-native";

import { Screen } from "@/components/ui/screen";
import { Text } from "@/components/ui/text";
import { spacing } from "@/theme/tokens";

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
  return (
    <Screen footer={footer}>
      <View style={styles.brand}>
        <Image
          source={require("../../../assets/images/icon.png")}
          style={styles.mark}
          accessibilityIgnoresInvertColors
          accessibilityLabel="Ambrace"
        />
      </View>
      <View style={styles.heading}>
        <Text variant="display">{title}</Text>
        <Text tone="muted">{description}</Text>
      </View>
      <View style={styles.form}>{children}</View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  brand: { marginTop: spacing.lg },
  mark: { width: 56, height: 56, borderRadius: 14 },
  heading: { gap: spacing.xs, marginTop: spacing.md },
  form: { gap: spacing.md, marginTop: spacing.md },
});
