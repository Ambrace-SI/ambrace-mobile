import { StyleSheet, View } from "react-native";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/feedback";
import { FoldSection } from "@/components/ui/fold-section";
import { Icon } from "@/components/ui/icon";
import { IconKey } from "@/components/ui/icon-key";
import type { IconName } from "@/components/ui/icon-paths";
import { OptionKey } from "@/components/ui/option-key";
import { Surface } from "@/components/ui/surface";
import { Text } from "@/components/ui/text";
import { useJoinedGroups } from "@/lib/groups/use-groups";
import { describeGroup } from "@/lib/groups/wording";
import { useTheme } from "@/theme/theme";
import { fonts, radius, spacing } from "@/theme/tokens";
import type { StudentAssignment } from "@/types/assignments";
import { BOARD_LABELS, type Profile } from "@/types/profile";

import { assignedMeta, firstNameOf } from "./home-view";

/** The two things to do from the menu: start afresh, or join a group. */
export function MenuActions({
  onNew,
  onJoin,
}: {
  onNew: () => void;
  onJoin: () => void;
}) {
  return (
    <View style={styles.actions}>
      <OptionKey
        title="New"
        accessibilityHint="Goes to Home with nothing chosen"
        leading={<Icon name="edit_square" size={22} />}
        onPress={onNew}
        style={styles.action}
      />
      <OptionKey
        title="Join group"
        accessibilityHint="Asks for the code from your teacher"
        leading={<Icon name="group_add" size={22} />}
        onPress={onJoin}
        style={styles.action}
      />
    </View>
  );
}

/** Vivas a teacher set that are still to do. Not shown when there are none. */
export function TeacherSection({
  pending,
  onPick,
}: {
  pending: StudentAssignment[];
  onPick: (assignment: StudentAssignment) => void;
}) {
  if (pending.length === 0) return null;
  return (
    <FoldSection title="Set by teacher">
      {pending.map((assignment) => (
        <OptionKey
          key={assignment.assignment_id}
          title={assignment.title}
          subtitle={assignedMeta(assignment)}
          accessibilityHint="Sets this viva up on Home"
          leading={<Well icon="assignment" ink />}
          onPress={() => onPick(assignment)}
        />
      ))}
    </FoldSection>
  );
}

/** The groups the student has joined. */
export function GroupsSection({
  onOpenGroup,
}: {
  onOpenGroup: (groupId: string) => void;
}) {
  const groups = useJoinedGroups();
  return (
    <FoldSection title="Your groups">
      {groups.isPending ? (
        <View
          accessibilityRole="progressbar"
          accessibilityLabel="Loading your groups"
        >
          <Skeleton />
        </View>
      ) : groups.isError ? (
        <View style={styles.failed}>
          <Text variant="small" tone="muted">
            We can&apos;t load your groups.
          </Text>
          <Button
            compact
            variant="secondary"
            label="Try again"
            busy={groups.isFetching}
            busyLabel="Trying…"
            onPress={() => void groups.refetch()}
          />
        </View>
      ) : groups.data.length === 0 ? (
        <Text variant="small" tone="muted" style={styles.inset}>
          You&apos;re not in a group yet. Your teacher can give you a code.
        </Text>
      ) : (
        groups.data.map((group) => (
          <OptionKey
            key={group.group_id}
            title={group.name}
            subtitle={describeGroup(group)}
            leading={<Well icon="groups" />}
            onPress={() => onOpenGroup(group.group_id)}
          />
        ))
      )}
    </FoldSection>
  );
}

/** Who is signed in, with the key to their profile and settings. */
export function ProfileFoot({
  profile,
  onOpenProfile,
}: {
  profile: Profile;
  onOpenProfile: () => void;
}) {
  const { colors } = useTheme();
  const firstName = firstNameOf(profile.name);
  const about = [
    profile.class_level === null ? null : `Class ${profile.class_level}`,
    profile.board ? BOARD_LABELS[profile.board] : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <View style={[styles.foot, { borderTopColor: colors.hairline }]}>
      <Surface look="sunkenSmall" radius="lg" style={styles.profile}>
        <View style={[styles.avatar, { backgroundColor: colors.primary }]}>
          <Text style={[styles.initial, { color: colors.primaryForeground }]}>
            {firstName.charAt(0)}
          </Text>
        </View>
        <View style={styles.flex}>
          <Text variant="heading" numberOfLines={1} style={styles.name}>
            {firstName}
          </Text>
          {about ? (
            <Text variant="small" tone="muted" numberOfLines={1}>
              {about}
            </Text>
          ) : null}
        </View>
        <IconKey
          icon="settings"
          size={48}
          accessibilityLabel="Your profile and settings"
          onPress={onOpenProfile}
        />
      </Surface>
    </View>
  );
}

/** A small square that holds a row's icon: sunken, or Ink for what a teacher set. */
function Well({ icon, ink = false }: { icon: IconName; ink?: boolean }) {
  const { colors } = useTheme();
  if (ink)
    return (
      <View style={[styles.well, { backgroundColor: colors.primary }]}>
        <Icon name={icon} size={20} color={colors.primaryForeground} />
      </View>
    );
  return (
    <Surface look="sunkenSmall" radius="md" style={styles.well}>
      <Icon name={icon} size={21} />
    </Surface>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  actions: { gap: 10 },
  action: { minHeight: 52 },
  inset: { paddingHorizontal: spacing.xs },
  failed: { gap: spacing.sm, paddingHorizontal: spacing.xs },
  well: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  foot: { paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth },
  profile: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md - spacing.xs,
    padding: spacing.sm,
  },
  name: { fontSize: 15, lineHeight: 21 },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  initial: { fontFamily: fonts.heading, fontSize: 17, lineHeight: 22 },
});
