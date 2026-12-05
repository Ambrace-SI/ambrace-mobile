import { type Href, useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { Button } from "@/components/ui/button";
import { Notice, Skeleton, StatePanel, toast } from "@/components/ui/feedback";
import { BackLink, Screen } from "@/components/ui/screen";
import { ConfirmSheet } from "@/components/ui/sheet";
import { Text } from "@/components/ui/text";
import { AssignedCard } from "@/components/viva/assigned-card";
import { reportPath } from "@/lib/auth/routes";
import {
  useAssigned,
  useJoinedGroups,
  useLeaveGroup,
} from "@/lib/groups/use-groups";
import { describeGroup } from "@/lib/groups/wording";
import { useVivaLaunch } from "@/lib/viva/launch";
import { spacing } from "@/theme/tokens";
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
  const groups = useJoinedGroups();
  const assigned = useAssigned();
  const leave = useLeaveGroup();
  const [confirming, setConfirming] = useState(false);

  const back = <BackLink label="Your groups" />;

  if (groups.isPending) {
    return (
      <Screen>
        {back}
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
      <Screen scroll={false}>
        {back}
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
      <Screen scroll={false}>
        {back}
        <StatePanel
          title="You're not in this group"
          body="You may have left it, or it was removed by whoever ran it."
          action={{ label: "Your groups", onPress: () => router.back() }}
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
        router.push(`${reportPath(assignment.session_id)}?from=group` as Href);
      return;
    }
    useVivaLaunch.getState().setLastError(null);
    useVivaLaunch.getState().setLaunch({ kind: "assigned", assignment });
    router.push("/viva");
  };

  const joined = new Date(group.joined_at);

  return (
    <Screen>
      {back}
      <View style={styles.head}>
        <Text variant="label" tone="muted">
          {describeGroup(group)}
        </Text>
        <Text variant="display" accessibilityRole="header">
          {group.name}
        </Text>
        {Number.isNaN(joined.getTime()) ? null : (
          <Text variant="small" tone="muted">
            Joined {JOINED.format(joined)}
          </Text>
        )}
      </View>

      <View style={styles.section}>
        <Text variant="heading" accessibilityRole="header">
          Vivas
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
          <View style={styles.empty}>
            <Text variant="heading">No vivas set yet</Text>
            <Text tone="muted">
              When {group.owner_name} sets a viva for this group, it appears
              here and on your home page. Your reports from it go to them as
              well.
            </Text>
          </View>
        ) : (
          vivas.map((assignment) => (
            <AssignedCard
              key={assignment.assignment_id}
              assignment={assignment}
              showOwner={false}
              actionLabel={assignment.status === "done" ? "Report" : "Start"}
              onAction={() => act(assignment)}
            />
          ))
        )}
      </View>

      <Button
        variant="ghost"
        label="Leave this group"
        tone="danger"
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
  head: { gap: spacing.xs },
  section: { gap: spacing.sm + 4, marginTop: spacing.md },
  empty: { gap: spacing.xs },
  leave: { marginTop: spacing.lg },
});
