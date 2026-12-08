import { Modal, Pressable, StyleSheet } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Icon } from "@/components/ui/icon";
import { OptionKey } from "@/components/ui/option-key";
import { Surface } from "@/components/ui/surface";
import { Text } from "@/components/ui/text";
import { useTheme } from "@/theme/theme";
import { spacing } from "@/theme/tokens";

/**
 * The languages an examiner can speak. Only English is ready; the others are
 * shown so a student knows they are coming, and cannot be chosen yet.
 */
export const LANGUAGES = [
  {
    id: "en",
    label: "English",
    detail: "Questions and answers in English",
    ready: true,
  },
  { id: "hi", label: "हिंदी", detail: "सवाल और जवाब हिंदी में", ready: false },
  {
    id: "hinglish",
    label: "Hinglish",
    detail: "Hindi and English, mixed",
    ready: false,
  },
] as const;

export const CURRENT_LANGUAGE = LANGUAGES[0];

/** How far below the top of the screen the menu opens: just under the top bar. */
const BELOW_BAR = 76;

/** A small menu under the language key. Tapping outside or Back closes it. */
export function LanguageMenu({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Close language menu"
        onPress={onClose}
        style={[StyleSheet.absoluteFill, { backgroundColor: colors.scrim }]}
      />
      <Surface
        look="panel"
        radius="xl"
        accessibilityViewIsModal
        style={[styles.menu, { top: insets.top + BELOW_BAR }]}
      >
        <Text
          variant="label"
          tone="muted"
          accessibilityRole="header"
          style={styles.heading}
        >
          Your examiner speaks
        </Text>
        {LANGUAGES.map((language) => (
          <OptionKey
            key={language.id}
            title={language.label}
            subtitle={language.detail}
            accessibilityLabel={
              language.ready
                ? `${language.label}, ${language.detail}`
                : `${language.label}, coming soon`
            }
            selected={language.id === CURRENT_LANGUAGE.id}
            disabled={!language.ready}
            onPress={onClose}
            trailing={
              language.ready ? (
                <Icon name="check_circle_filled" size={22} />
              ) : (
                <Surface look="sunkenSmall" radius="pill" style={styles.soon}>
                  <Text variant="label" tone="muted" style={styles.soonText}>
                    Soon
                  </Text>
                </Surface>
              )
            }
          />
        ))}
      </Surface>
    </Modal>
  );
}

const styles = StyleSheet.create({
  menu: {
    position: "absolute",
    right: spacing.md,
    width: 286,
    padding: spacing.sm,
    gap: 6,
  },
  heading: {
    paddingTop: spacing.sm,
    paddingHorizontal: 10,
    paddingBottom: spacing.xs,
  },
  soon: { paddingHorizontal: spacing.sm, paddingVertical: spacing.xs },
  soonText: { fontSize: 11, lineHeight: 14 },
});
