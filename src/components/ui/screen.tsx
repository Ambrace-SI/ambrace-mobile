import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import type { ReactNode } from "react";
import {
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { type Edge, SafeAreaView } from "react-native-safe-area-context";

import { useTabBarSpace } from "@/components/app/tab-bar";
import { useTheme } from "@/theme/theme";
import { MIN_TOUCH_TARGET, spacing } from "@/theme/tokens";

import { Text } from "./text";

type ScreenProps = {
  children: ReactNode;
  /** Pinned to the bottom, within thumb reach, above the keyboard. */
  footer?: ReactNode;
  scroll?: boolean;
  edges?: Edge[];
  padded?: boolean;
  /** A tab screen: leaves room for the floating bar at the bottom. */
  tabs?: boolean;
};

/**
 * The frame every screen sits in: safe-area insets, a scrolling body that
 * stays clear of the keyboard, and an optional pinned footer for the main
 * action.
 *
 * Keyboard avoidance pads rather than resizes: the "height" mode kept a stale
 * height after the keyboard closed and pushed the footer under the tab bar.
 */
export function Screen({
  children,
  footer,
  scroll = true,
  edges = ["top", "bottom"],
  padded = true,
  tabs = false,
}: ScreenProps) {
  const { colors } = useTheme();
  const barSpace = useTabBarSpace();
  const clear = tabs ? { paddingBottom: barSpace } : null;
  const body = scroll ? (
    <ScrollView
      style={styles.flex}
      contentContainerStyle={[
        styles.content,
        padded && styles.padded,
        !footer && clear,
      ]}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      {children}
    </ScrollView>
  ) : (
    <View style={[styles.flex, padded && styles.padded]}>{children}</View>
  );

  return (
    <SafeAreaView
      edges={edges}
      style={[styles.flex, { backgroundColor: colors.background }]}
    >
      <KeyboardAvoidingView style={styles.flex} behavior="padding">
        {body}
        {footer ? <View style={[styles.footer, clear]}>{footer}</View> : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/** A back arrow with a label saying where it goes. */
export function BackLink({
  label,
  onPress,
}: {
  label: string;
  onPress?: () => void;
}) {
  const router = useRouter();
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Back to ${label}`}
      hitSlop={8}
      onPress={
        onPress ??
        (() => (router.canGoBack() ? router.back() : router.replace("/")))
      }
      style={styles.back}
    >
      <Feather name="arrow-left" size={20} color={colors.foreground} />
      <Text variant="small">{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { flexGrow: 1, gap: spacing.md },
  padded: { padding: spacing.lg },
  footer: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
    gap: spacing.sm,
  },
  back: {
    minHeight: MIN_TOUCH_TARGET,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    alignSelf: "flex-start",
  },
});
