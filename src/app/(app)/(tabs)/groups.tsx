import { Feather } from "@expo/vector-icons";
import { type Href, useRouter } from "expo-router";
import { useState } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Button } from "@/components/ui/button";
import { Skeleton, StatePanel } from "@/components/ui/feedback";
import { Text } from "@/components/ui/text";
import { JOIN_PATH, studentGroupPath } from "@/lib/auth/routes";
import { useJoinedGroups, usePendingAssigned } from "@/lib/groups/use-groups";
import { describeGroup } from "@/lib/groups/wording";
import { useTabBarSpace } from "@/components/app/tab-bar";
import { useTheme } from "@/theme/theme";
import { MIN_TOUCH_TARGET, radius, spacing } from "@/theme/tokens";

/** The groups a student belongs to. Their teachers set vivas through these. */
export default function GroupsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const barSpace = useTabBarSpace();
  const groups = useJoinedGroups();
  const waiting = usePendingAssigned();
  const [pulled, setPulled] = useState(false);

  const openJoin = () => router.push(JOIN_PATH as Href);
  const hasGroups = (groups.data?.length ?? 0) > 0;

  return (
    <SafeAreaView
      edges={["top"]}
      style={[styles.flex, { backgroundColor: colors.background }]}
    >
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: barSpace }]}
        refreshControl={
          <RefreshControl
            refreshing={pulled}
            tintColor={colors.foreground}
            onRefresh={() => {
              setPulled(true);
              void groups.refetch().finally(() => setPulled(false));
            }}
          />
        }
      >
        <View style={styles.header}>
          <Text
            variant="display"
            accessibilityRole="header"
            style={styles.title}
          >
            Groups
          </Text>
          {/* Joining is rare once you are in a group, so it stays small. */}
          {hasGroups ? (
            <Button
              compact
              variant="secondary"
              label="Join"
              accessibilityLabel="Join a group"
              icon={<Feather name="plus" size={18} color={colors.foreground} />}
              onPress={openJoin}
            />
          ) : null}
        </View>

        {groups.isPending ? (
          <View
            accessibilityRole="progressbar"
            accessibilityLabel="Loading your groups"
          >
            <Skeleton />
            <Skeleton style={{ marginTop: spacing.sm + 4 }} />
          </View>
        ) : groups.isError ? (
          <StatePanel
            title="We can't load your groups"
            body="Check your connection and try again."
            action={{
              label: "Try again",
              busy: groups.isFetching,
              busyLabel: "Trying…",
              onPress: () => void groups.refetch(),
            }}
          />
        ) : groups.data.length === 0 ? (
          <>
            <Text tone="muted">
              You&apos;re not in any groups yet. Ask your teacher for their
              group code, and the vivas they set will appear here.
            </Text>
            <Button label="Join a group" onPress={openJoin} />
          </>
        ) : (
          <>
            {groups.data.map((group) => {
              const count = waiting.filter(
                (assignment) => assignment.group_id === group.group_id,
              ).length;
              return (
                <Pressable
                  key={group.group_id}
                  accessibilityRole="button"
                  accessibilityLabel={`${group.name}, ${describeGroup(group)}`}
                  onPress={() =>
                    router.push(studentGroupPath(group.group_id) as Href)
                  }
                  style={({ pressed }) => [
                    styles.card,
                    {
                      backgroundColor: pressed ? colors.muted : colors.card,
                    },
                  ]}
                >
                  <View style={styles.cardText}>
                    <Text variant="heading" numberOfLines={2}>
                      {group.name}
                    </Text>
                    <Text variant="small" tone="muted" numberOfLines={2}>
                      {describeGroup(group)}
                    </Text>
                    {count > 0 ? (
                      <Text variant="small" tone="ember">
                        {count === 1
                          ? "1 viva waiting"
                          : `${count} vivas waiting`}
                      </Text>
                    ) : null}
                  </View>
                  <Feather
                    name="chevron-right"
                    size={20}
                    color={colors.mutedForeground}
                  />
                </Pressable>
              );
            })}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: spacing.lg, gap: spacing.sm + 4, flexGrow: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    marginTop: spacing.sm,
    marginBottom: spacing.xs,
  },
  title: { flex: 1 },
  card: {
    minHeight: MIN_TOUCH_TARGET + 20,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
  },
  cardText: { flex: 1, gap: 2 },
});
