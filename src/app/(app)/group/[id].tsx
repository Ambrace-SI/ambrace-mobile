import { type Href, useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { Notice, Skeleton, StatePanel, toast } from "@/components/ui/feedback";
import { Icon } from "@/components/ui/icon";
import { OptionKey } from "@/components/ui/option-key";
import { Screen, TopBar } from "@/components/ui/screen";
import { ConfirmSheet } from "@/components/ui/sheet";
import { Surface } from "@/components/ui/surface";
import { Text } from "@/components/ui/text";
import { reportPath } from "@/lib/auth/routes";
import { assignedDetail } from "@/lib/groups/assigned-detail";
import {
  useAssigned,
  useJoinedGroups,
  useLeaveGroup,
} from "@/lib/groups/use-groups";
import { describeGroup } from "@/lib/groups/wording";
import { useVivaLaunch } from "@/lib/viva/launch";
import { useTheme } from "@/theme/theme";
import { fonts, radius, spacing } from "@/theme/tokens";
import type { StudentAssignment } from "@/types/assignments";

const JOINED = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

/** One group: the vivas its teacher has set, and the way out. */
export default function GroupScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { colors } = useTheme();
  const groups = useJoinedGroups();
  const assigned = useAssigned();
  const leave = useLeaveGroup();
  const [confirming, setConfirming] = useState(false);

  const bar = <TopBar title="Group" />;

  if (groups.isPending) {
    return (
      <Screen ground bar={bar}>
        <View
          accessibilityRole="progressbar"
          accessibilityLabel="Loading this group"
        >
          <Skeleton style={{ height: 96 }} />
        </View>
        <Skeleton />
      </Screen>
    );
  }
  if (groups.isError) {
    return (
      <Screen ground bar={bar} scroll={false}>
        <StatePanel
          title="We can't load this group"
          body="Check your connection and try again."
          action={{
            label: "Try again",
            busy: groups.isFetching,
            busyLabel: "Trying…",
            onPress: () => void groups.refetch(),
          }}
        />
      </Screen>
    );
  }

  // There is no single-group endpoint for students: the joined list is the truth.
  const group = groups.data.find((joined) => joined.group_id === id);
  if (!group) {
    return (
      <Screen ground bar={bar} scroll={false}>
        <StatePanel
          title="You're not in this group"
          body="You may have left it, or it was removed by whoever ran it."
          action={{ label: "Back to home", onPress: () => router.back() }}
        />
      </Screen>
    );
  }

  const vivas = (assigned.data ?? []).filter(
    (assignment) => assignment.group_id === group.group_id,
  );

  const act = (assignment: StudentAssignment) => {
    if (assignment.status === "done") {
      if (assignment.session_id)
        router.push(reportPath(assignment.session_id) as Href);
      return;
    }
    useVivaLaunch.getState().setLastError(null);
    useVivaLaunch.getState().setLaunch({ kind: "assigned", assignment });
    router.push("/viva");
  };

  const joined = new Date(group.joined_at);

  return (
    <Screen ground bar={bar}>
      <View style={styles.head}>
        <Text variant="label" tone="muted">
          {describeGroup(group)}
        </Text>
        <Text accessibilityRole="header" style={styles.name}>
          {group.name}
        </Text>
        {Number.isNaN(joined.getTime()) ? null : (
          <Text variant="small" tone="muted">
            Joined {JOINED.format(joined)}
          </Text>
        )}
      </View>

      <View style={styles.section}>
        <Text
          variant="label"
          tone="muted"
          accessibilityRole="header"
          style={styles.inset}
        >
          Vivas from {group.owner_name}
        </Text>
        {assigned.isPending ? (
          <Skeleton />
        ) : assigned.isError ? (
          <Notice
            tone="danger"
            action={{
              label: "Try again",
              onPress: () => void assigned.refetch(),
            }}
          >
            We couldn&apos;t load the vivas.
          </Notice>
        ) : vivas.length === 0 ? (
          <Surface look="sunkenSmall" style={styles.empty}>
            <Text variant="heading" style={styles.emptyTitle}>
              No vivas set yet
            </Text>
            <Text variant="small" tone="muted">
              When {group.owner_name} sets a viva for this group, it appears
              here and in your menu. Your reports from it go to them as well.
            </Text>
          </Surface>
        ) : (
          vivas.map((assignment) => {
            const done = assignment.status === "done";
            const action = done ? "Report" : "Start";
            return (
              <OptionKey
                key={assignment.assignment_id}
                title={assignment.title}
                subtitle={assignedDetail(assignment, { showOwner: false })}
                accessibilityLabel={`${action}: ${assignment.title}`}
                leading={
                  done ? (
                    <Surface look="sunkenSmall" radius="md" style={styles.well}>
                      <Icon name="check_circle_filled" size={21} />
                    </Surface>
                  ) : (
                    <View
                      style={[styles.well, { backgroundColor: colors.primary }]}
                    >
                      <Icon
                        name="assignment"
                        size={20}
                        color={colors.primaryForeground}
                      />
                    </View>
                  )
                }
                trailing={
                  <View style={styles.action}>
                    <Text variant="label">{action}</Text>
                    <Icon
                      name="chevron_right"
                      size={20}
                      color={colors.mutedForeground}
                    />
                  </View>
                }
                onPress={() => act(assignment)}
              />
            );
          })
        )}
      </View>

      <OptionKey
        title="Leave this group"
        look="flat"
        leading={<Icon name="logout" size={20} color={colors.destructive} />}
        onPress={() => setConfirming(true)}
        style={styles.leave}
      />

      <ConfirmSheet
        visible={confirming}
        onClose={() => setConfirming(false)}
        title="Leave this group?"
        description={`${group.owner_name} will no longer be able to set you vivas here. You can rejoin with their code.`}
        confirmLabel="Leave group"
        cancelLabel="Stay"
        destructive
        busy={leave.isPending}
        onConfirm={() =>
          leave.mutate(group.group_id, {
            onSuccess: () => {
              toast.success(`You left ${group.name}`);
              router.back();
            },
            onError: () => {
              setConfirming(false);
              toast.error("Couldn't leave the group. Try again.");
            },
          })
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { gap: spacing.xs, paddingHorizontal: spacing.xs },
  name: { fontFamily: fonts.headingLight, fontSize: 30, lineHeight: 38 },
  section: { gap: 10, marginTop: spacing.sm },
  inset: { paddingHorizontal: spacing.xs },
  empty: { padding: spacing.md, gap: spacing.xs },
  emptyTitle: { fontSize: 15, lineHeight: 21 },
  well: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  action: { flexDirection: "row", alignItems: "center", gap: 2 },
  leave: { minHeight: 52, marginTop: spacing.md },
});
