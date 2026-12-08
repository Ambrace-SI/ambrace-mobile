import { type ReactNode, useMemo, useState } from "react";
import {
  Animated,
  KeyboardAvoidingView,
  Modal,
  PanResponder,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useTheme } from "@/theme/theme";
import { radius, spacing } from "@/theme/tokens";

import { Button } from "./button";
import { Text } from "./text";

type SheetProps = {
  visible: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  /**
   * Drawn in place of the title and description, for a sheet with its own
   * top row. The title is still what a screen reader calls the sheet.
   */
  header?: ReactNode;
  /** Sits on the UI v2 page colour, so raised keys inside it look cut from it. */
  ground?: boolean;
  /** A sheet the student must answer cannot be dismissed by tapping outside. */
  dismissable?: boolean;
};

/** How far, or how fast, a sheet must be pulled down before it closes. */
const CLOSE_DISTANCE = 96;
const CLOSE_SPEED = 0.8;

/**
 * A panel that rises from the bottom edge, where a thumb can reach it. The
 * phone's back button closes it, and so does pulling it down by its top.
 */
export function Sheet({
  visible,
  onClose,
  title,
  description,
  children,
  header,
  ground = false,
  dismissable = true,
}: SheetProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [pull] = useState(() => new Animated.Value(0));
  // Only the top of the panel drags, so fields and lists inside keep their
  // own touches.
  const drag = useMemo(
    () =>
      PanResponder.create({
        // Nothing in the top of the panel is pressable, so it can take the
        // touch from the start.
        onStartShouldSetPanResponder: () => dismissable,
        onPanResponderMove: (_, { dy }) => pull.setValue(Math.max(0, dy)),
        onPanResponderRelease: (_, { dy, vy }) => {
          if (dy > CLOSE_DISTANCE || vy > CLOSE_SPEED) onClose();
          else
            Animated.spring(pull, {
              toValue: 0,
              useNativeDriver: true,
              bounciness: 0,
            }).start();
        },
        onPanResponderTerminate: () => pull.setValue(0),
      }),
    [dismissable, onClose, pull],
  );
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={dismissable ? onClose : undefined}
      onShow={() => pull.setValue(0)}
    >
      <KeyboardAvoidingView style={styles.flex} behavior="padding">
        <Pressable
          accessibilityLabel={dismissable ? "Close" : undefined}
          accessible={dismissable}
          style={[styles.scrim, { backgroundColor: colors.scrim }]}
          onPress={dismissable ? onClose : undefined}
        />
        <Animated.View
          accessibilityViewIsModal
          accessibilityLabel={header ? title : undefined}
          style={[
            styles.panel,
            {
              backgroundColor: ground ? colors.ground : colors.background,
              paddingBottom: insets.bottom + spacing.md,
              transform: [{ translateY: pull }],
            },
          ]}
        >
          {header ? (
            <>
              {/* Keys in the header keep their touches: only the grabber drags. */}
              <View style={styles.handle} {...drag.panHandlers}>
                <View
                  style={[styles.grabber, { backgroundColor: colors.border }]}
                />
              </View>
              {header}
            </>
          ) : (
            <View style={styles.top} {...drag.panHandlers}>
              <View
                style={[styles.grabber, { backgroundColor: colors.border }]}
              />
              <Text variant="title">{title}</Text>
              {description ? <Text tone="muted">{description}</Text> : null}
            </View>
          )}
          {children}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/**
 * The two buttons that end a form in a sheet: the way out stays quiet at the
 * left, the main action is filled at the right, under the thumb.
 */
export function SheetActions({
  onCancel,
  cancelLabel = "Cancel",
  children,
}: {
  onCancel: () => void;
  cancelLabel?: string;
  /** The main action, as one Button. */
  children: ReactNode;
}) {
  return (
    <View style={styles.row}>
      <Button variant="ghost" label={cancelLabel} onPress={onCancel} />
      <View style={styles.main}>{children}</View>
    </View>
  );
}

type ConfirmSheetProps = {
  visible: boolean;
  onClose: () => void;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  destructive?: boolean;
  busy?: boolean;
  onConfirm: () => void;
};

/** Asks before anything that cannot be undone. The safe answer is the lower button. */
export function ConfirmSheet({
  visible,
  onClose,
  title,
  description,
  confirmLabel,
  cancelLabel = "Cancel",
  destructive,
  busy,
  onConfirm,
}: ConfirmSheetProps) {
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={title}
      description={description}
    >
      <View style={styles.actions}>
        <Button
          label={confirmLabel}
          variant={destructive ? "danger" : "primary"}
          busy={busy}
          onPress={onConfirm}
        />
        <Button label={cancelLabel} variant="secondary" onPress={onClose} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, justifyContent: "flex-end" },
  scrim: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 },
  panel: {
    maxHeight: "88%",
    padding: spacing.lg,
    gap: spacing.md,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
  },
  top: { gap: spacing.md },
  // Taller than the grabber it holds, so a thumb can find it.
  handle: { marginTop: -spacing.md, paddingTop: spacing.md },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  main: { flex: 1 },
  grabber: {
    alignSelf: "center",
    width: 40,
    height: 4,
    borderRadius: radius.pill,
    marginBottom: spacing.xs,
  },
  actions: { gap: spacing.sm, marginTop: spacing.sm },
});
