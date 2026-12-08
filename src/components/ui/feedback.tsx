import { Feather } from "@expo/vector-icons";
import { type ReactNode, useEffect, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  Pressable,
  StyleSheet,
  View,
  type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { create } from "zustand";

import { useTheme } from "@/theme/theme";
import { MIN_TOUCH_TARGET, radius, spacing } from "@/theme/tokens";

import { Button } from "./button";
import { Icon } from "./icon";
import { useSurfaceStyle } from "./surface";
import { Text } from "./text";

/** An inline message about the screen it sits on. */
export function Notice({
  tone = "info",
  children,
  action,
  onDismiss,
}: {
  tone?: "info" | "danger";
  children: ReactNode;
  action?: { label: string; onPress: () => void };
  onDismiss?: () => void;
}) {
  const { colors } = useTheme();
  const well = useSurfaceStyle("sunkenSmall");
  return (
    <View
      accessibilityRole="alert"
      style={[
        styles.notice,
        well,
        tone === "danger" && {
          borderWidth: 1,
          borderColor: colors.destructive,
          borderTopColor: colors.destructive,
        },
      ]}
    >
      <View style={styles.noticeBody}>
        <Text variant="small" tone={tone === "danger" ? "danger" : "default"}>
          {children}
        </Text>
        {action ? (
          <Button
            compact
            variant="secondary"
            label={action.label}
            onPress={action.onPress}
            style={styles.noticeAction}
          />
        ) : null}
      </View>
      {onDismiss ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Dismiss"
          hitSlop={12}
          onPress={onDismiss}
        >
          <Icon name="close" size={18} color={colors.mutedForeground} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** A whole-screen message: nothing here yet, or something went wrong. */
export function StatePanel({
  label,
  title,
  body,
  action,
  secondaryAction,
}: {
  label?: string;
  title: string;
  body?: string;
  action?: {
    label: string;
    onPress: () => void;
    busy?: boolean;
    busyLabel?: string;
  };
  secondaryAction?: { label: string; onPress: () => void };
}) {
  return (
    <View style={styles.state}>
      {label ? (
        <Text variant="label" tone="muted" center>
          {label}
        </Text>
      ) : null}
      <Text variant="title" center>
        {title}
      </Text>
      {body ? (
        <Text tone="muted" center>
          {body}
        </Text>
      ) : null}
      {action ? (
        <Button
          label={action.label}
          busy={action.busy}
          busyLabel={action.busyLabel}
          onPress={action.onPress}
          style={styles.stateAction}
        />
      ) : null}
      {secondaryAction ? (
        <Button
          variant="ghost"
          label={secondaryAction.label}
          onPress={secondaryAction.onPress}
        />
      ) : null}
    </View>
  );
}

/** A soft pulsing block that holds the place of content still loading. */
export function Skeleton({ style }: { style?: ViewStyle }) {
  const { colors } = useTheme();
  const [opacity] = useState(() => new Animated.Value(0.5));

  useEffect(() => {
    let animation: Animated.CompositeAnimation | null = null;
    let cancelled = false;
    // Students who ask the phone for less motion get a still placeholder.
    void AccessibilityInfo.isReduceMotionEnabled().then((reduced) => {
      if (cancelled || reduced) return;
      animation = Animated.loop(
        Animated.sequence([
          Animated.timing(opacity, {
            toValue: 1,
            duration: 700,
            useNativeDriver: true,
          }),
          Animated.timing(opacity, {
            toValue: 0.5,
            duration: 700,
            useNativeDriver: true,
          }),
        ]),
      );
      animation.start();
    });
    return () => {
      cancelled = true;
      animation?.stop();
    };
  }, [opacity]);

  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.skeleton,
        { backgroundColor: colors.muted, opacity },
        style,
      ]}
    />
  );
}

type ToastTone = "success" | "error" | "info";
type ToastState = {
  toast: { id: number; message: string; tone: ToastTone } | null;
  show: (message: string, tone?: ToastTone) => void;
  hide: (id: number) => void;
};

const useToastStore = create<ToastState>((set, get) => ({
  toast: null,
  show: (message, tone = "info") =>
    set({ toast: { id: (get().toast?.id ?? 0) + 1, message, tone } }),
  hide: (id) => {
    if (get().toast?.id === id) set({ toast: null });
  },
}));

/** A brief confirmation that needs no answer. One at a time; a new one replaces the old. */
export const toast = {
  success: (message: string) =>
    useToastStore.getState().show(message, "success"),
  error: (message: string) => useToastStore.getState().show(message, "error"),
  info: (message: string) => useToastStore.getState().show(message, "info"),
};

const TOAST_MS = 4000;

/** Mounted once, at the root. */
export function ToastHost() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const current = useToastStore((state) => state.toast);
  const hide = useToastStore((state) => state.hide);

  useEffect(() => {
    if (!current) return;
    AccessibilityInfo.announceForAccessibility(current.message);
    const timer = setTimeout(() => hide(current.id), TOAST_MS);
    return () => clearTimeout(timer);
  }, [current, hide]);

  if (!current) return null;
  const icon =
    current.tone === "success"
      ? ("check-circle" as const)
      : current.tone === "error"
        ? ("alert-circle" as const)
        : ("info" as const);

  return (
    <View
      pointerEvents="box-none"
      style={[styles.toastHost, { bottom: insets.bottom + 88 }]}
    >
      <Pressable
        accessibilityRole="alert"
        onPress={() => hide(current.id)}
        style={[styles.toast, { backgroundColor: colors.primary }]}
      >
        <Feather name={icon} size={18} color={colors.primaryForeground} />
        <Text variant="small" tone="inverse" style={styles.toastText}>
          {current.message}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  notice: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.key,
    borderCurve: "continuous",
  },
  noticeBody: { flex: 1, gap: spacing.sm },
  noticeAction: { alignSelf: "flex-start" },
  state: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm + 4,
    padding: spacing.lg,
  },
  stateAction: { alignSelf: "stretch", marginTop: spacing.md },
  skeleton: { height: 72, borderRadius: radius.md },
  toastHost: {
    position: "absolute",
    left: spacing.md,
    right: spacing.md,
    alignItems: "center",
  },
  toast: {
    minHeight: MIN_TOUCH_TARGET,
    maxWidth: 480,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    borderRadius: radius.md,
  },
  toastText: { flexShrink: 1 },
});
