import { Modal, Pressable, StyleSheet } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Icon } from "@/components/ui/icon";
import { OptionKey } from "@/components/ui/option-key";
import { Surface } from "@/components/ui/surface";
import { Text } from "@/components/ui/text";
import { useTheme } from "@/theme/theme";
import { spacing } from "@/theme/tokens";
import { LANGUAGES, type VivaLanguage } from "@/types/profile";

/** How far below the top of the screen the menu opens: just under the top bar. */
const BELOW_BAR = 76;

/**
 * A small menu under the language key: the student's preferred language,
 * saved to their profile. Tapping outside or Back closes it.
 */
export function LanguageMenu({
  visible,
  value,
  onChoose,
  onClose,
}: {
  visible: boolean;
  value: VivaLanguage;
  onChoose: (language: VivaLanguage) => void;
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
          Ambrace speaks
        </Text>
        {LANGUAGES.map((language) => {
          const selected = language.id === value;
          return (
            <OptionKey
              key={language.id}
              title={language.label}
              subtitle={language.detail}
              accessibilityLabel={`${language.label}, ${language.detail}`}
              selected={selected}
              onPress={() => {
                if (!selected) onChoose(language.id);
                onClose();
              }}
              trailing={
                selected ? (
                  <Icon name="check_circle_filled" size={22} />
                ) : undefined
              }
            />
          );
        })}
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
});
