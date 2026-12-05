import { StyleSheet, View } from "react-native";

import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { useTheme } from "@/theme/theme";
import { radius, spacing } from "@/theme/tokens";
import type { StudentAssignment } from "@/types/assignments";

const DUE = new Intl.DateTimeFormat("en-IN", {
  weekday: "short",
  day: "numeric",
  month: "short",
});

/** A due day (YYYY-MM-DD) read as the student's own calendar day. */
export function dueText(dueOn: string | null): string | null {
  if (!dueOn) return null;
  const [year, month, day] = dueOn.split("-").map(Number);
  return `Due ${DUE.format(new Date(year, month - 1, day))}`;
}

/** One viva a teacher set: what it is, who set it, when it is due, and what to do. */
export function AssignedCard({
  assignment,
  showOwner = true,
  actionLabel = "Start",
  onAction,
}: {
  assignment: StudentAssignment;
  showOwner?: boolean;
  actionLabel?: string;
  onAction: () => void;
}) {
  const { colors } = useTheme();
  const detail = [
    assignment.subject_name,
    showOwner ? assignment.owner_name : null,
    assignment.status === "done" ? "Done" : dueText(assignment.due_on),
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: colors.card, borderColor: colors.border },
      ]}
    >
      <View style={styles.text}>
        <Text variant="heading" numberOfLines={2}>
          {assignment.title}
        </Text>
        <Text variant="small" tone="muted" numberOfLines={2}>
          {detail}
        </Text>
      </View>
      <Button
        compact
        variant={assignment.status === "done" ? "secondary" : "ember"}
        label={actionLabel}
        accessibilityLabel={`${actionLabel}: ${assignment.title}`}
        onPress={onAction}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.md,
    borderWidth: 1,
    borderRadius: radius.lg,
  },
  text: { flex: 1, gap: 2 },
});
