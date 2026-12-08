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

import { useTheme } from "@/theme/theme";
import { fonts, MIN_TOUCH_TARGET, spacing } from "@/theme/tokens";

import { IconKey } from "./icon-key";
import { Text } from "./text";

type ScreenProps = {
  children: ReactNode;
  /** Pinned to the bottom, within thumb reach, above the keyboard. */
  footer?: ReactNode;
  scroll?: boolean;
  edges?: Edge[];
  padded?: boolean;
  /** Stays at the top while the body scrolls: usually a `TopBar`. */
  bar?: ReactNode;
  /** Sits on the UI v2 page colour, so raised and sunken shapes look cut from it. */
  ground?: boolean;
};

/**
 * The frame every screen sits in: safe-area insets, a scrolling body that
 * stays clear of the keyboard, and an optional pinned footer for the main
 * action.
 *
 * Keyboard avoidance pads rather than resizes: the "height" mode kept a stale
 * height after the keyboard closed and pushed the footer off the screen.
 */
export function Screen({
  children,
  footer,
  scroll = true,
  edges = ["top", "bottom"],
  padded = true,
  bar,
  ground = false,
}: ScreenProps) {
  const { colors } = useTheme();
  // UI v2 screens line their content up with the top bar's keys.
  const padding = !padded ? null : ground ? styles.paddedGround : styles.padded;
  const body = scroll ? (
    <ScrollView
      style={styles.flex}
      contentContainerStyle={[styles.content, padding]}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      {children}
    </ScrollView>
  ) : (
    <View style={[styles.flex, padding]}>{children}</View>
  );

  return (
    <SafeAreaView
      edges={edges}
      style={[
        styles.flex,
        { backgroundColor: ground ? colors.ground : colors.background },
      ]}
    >
      <KeyboardAvoidingView style={styles.flex} behavior="padding">
        {bar}
        {body}
        {footer ? (
          <View style={[styles.footer, ground && styles.footerGround]}>
            {footer}
          </View>
        ) : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/**
 * The top of a UI v2 screen: a key that leaves it, then the screen's name.
 * A sheet-like screen passes `close` and gets a cross instead of an arrow.
 */
export function TopBar({
  title,
  close = false,
  onBack,
}: {
  title: string;
  close?: boolean;
  onBack?: () => void;
}) {
  const router = useRouter();
  return (
    <View style={styles.bar}>
      <IconKey
        icon={close ? "close" : "arrow_back"}
        accessibilityLabel={close ? "Close" : "Back"}
        onPress={
          onBack ??
          (() => (router.canGoBack() ? router.back() : router.replace("/")))
        }
      />
      <Text accessibilityRole="header" numberOfLines={1} style={styles.title}>
        {title}
      </Text>
    </View>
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
  paddedGround: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: spacing.lg,
  },
  footerGround: { paddingHorizontal: spacing.md },
  footer: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
    gap: spacing.sm,
  },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md - spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  title: {
    flex: 1,
    fontFamily: fonts.headingRegular,
    fontSize: 22,
    lineHeight: 28,
  },
  back: {
    minHeight: MIN_TOUCH_TARGET,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    alignSelf: "flex-start",
  },
});
