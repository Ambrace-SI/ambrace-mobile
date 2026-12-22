import { StyleSheet, View } from "react-native";

import { Icon } from "@/components/ui/icon";
import { OptionKey } from "@/components/ui/option-key";
import { Text } from "@/components/ui/text";
import { subjectIcon } from "@/lib/curriculum/subject-icon";
import type { CurriculumSubject } from "@/lib/curriculum/types";
import { useTheme } from "@/theme/theme";

/** The most subjects a profile can hold; the backend enforces the same. */
export const MAX_SUBJECTS = 12;

/**
 * The subjects a student studies, ticked from their class's list. Home then
 * offers only those; none ticked means every subject is offered.
 */
export function SubjectsPicker({
  subjects,
  value,
  onChange,
}: {
  subjects: readonly CurriculumSubject[];
  value: readonly string[];
  onChange: (subjectIds: string[]) => void;
}) {
  const { colors } = useTheme();
  const full = value.length >= MAX_SUBJECTS;
  return (
    <View style={styles.list}>
      <Text variant="small" tone="muted" accessibilityLiveRegion="polite">
        {value.length === 0
          ? "None chosen: every subject is shown."
          : full
            ? `${MAX_SUBJECTS} chosen, the most you can have.`
            : `${value.length} chosen`}
      </Text>
      {subjects.map((subject) => {
        const selected = value.includes(subject.id);
        return (
          <OptionKey
            key={subject.id}
            title={subject.name}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: selected }}
            selected={selected}
            disabled={full && !selected}
            haptic
            leading={
              <Icon
                name={subjectIcon(subject.id)}
                size={22}
                color={colors.mutedForeground}
              />
            }
            onPress={() =>
              onChange(
                selected
                  ? value.filter((id) => id !== subject.id)
                  : [...value, subject.id],
              )
            }
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 10 },
});
