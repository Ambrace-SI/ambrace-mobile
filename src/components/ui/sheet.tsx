import type { ReactNode } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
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
  /** A sheet the student must answer cannot be dismissed by tapping outside. */
  dismissable?: boolean;
};

/**
 * A panel that rises from the bottom edge, where a thumb can reach it. The
 * phone's back button closes it.
 */
export function Sheet({
  visible,
  onClose,
  title,
  description,
  children,
  dismissable = true,
}: SheetProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={dismissable ? onClose : undefined}
    >
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <Pressable
          accessibilityLabel={dismissable ? "Close" : undefined}
          accessible={dismissable}
          style={[styles.scrim, { backgroundColor: colors.scrim }]}
          onPress={dismissable ? onClose : undefined}
        />
        <View
          accessibilityViewIsModal
          style={[
            styles.panel,
            {
              backgroundColor: colors.background,
              borderColor: colors.border,
              paddingBottom: insets.bottom + spacing.md,
            },
          ]}
        >
          <View style={[styles.grabber, { backgroundColor: colors.border }]} />
          <Text variant="title">{title}</Text>
          {description ? <Text tone="muted">{description}</Text> : null}
          {children}
        </View>
      </KeyboardAvoidingView>
    </Modal>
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
    borderTopLeftRadius: radius.lg + 8,
    borderTopRightRadius: radius.lg + 8,
    borderWidth: 1,
    borderBottomWidth: 0,
  },
  grabber: {
    alignSelf: "center",
    width: 40,
    height: 4,
    borderRadius: radius.pill,
    marginBottom: spacing.xs,
  },
  actions: { gap: spacing.sm, marginTop: spacing.sm },
});
