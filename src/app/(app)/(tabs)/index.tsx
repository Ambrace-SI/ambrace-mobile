import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { OrbMark } from "@/components/app/orb-mark";
import { Button } from "@/components/ui/button";
import { Notice, Skeleton } from "@/components/ui/feedback";
import { Screen } from "@/components/ui/screen";
import { Text } from "@/components/ui/text";
import { AssignedCard } from "@/components/viva/assigned-card";
import { ChapterFlow } from "@/components/viva/chapter-flow";
import { usePendingAssigned } from "@/lib/groups/use-groups";
import { useMe } from "@/lib/hooks/use-me";
import { useVivaSetup } from "@/lib/hooks/use-viva-setup";
import { useVivaLaunch, type VivaLaunch } from "@/lib/viva/launch";
import {
  type RecentChapter,
  useRecentChapters,
} from "@/lib/viva/recent-chapters";
import { useTheme } from "@/theme/theme";
import { MIN_TOUCH_TARGET, radius, spacing } from "@/theme/tokens";
import { BOARD_LABELS, type Profile } from "@/types/profile";

const ASSIGNED_SHOWN = 3;
const RECENT_SHOWN = 2;

const DAY = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
});

export default function HomeScreen() {
  const { data: me } = useMe();
  const profile = me?.profile;

  if (!profile || profile.class_level === null) {
    return (
      <Screen tabs edges={["top"]}>
        <View
          accessibilityRole="progressbar"
          accessibilityLabel="Getting ready"
        >
          <Skeleton style={{ height: 72 }} />
        </View>
        <Skeleton style={{ height: 200, borderRadius: radius.xl }} />
      </Screen>
    );
  }
  return <Home profile={profile} classLevel={profile.class_level} />;
}

/** "kaushal test" greets as "Kaushal": a name typed in a hurry still reads as a name. */
function firstNameOf(name: string): string {
  const first = name.trim().split(/\s+/)[0] ?? "";
  return first.charAt(0).toLocaleUpperCase() + first.slice(1);
}

/**
 * Where a student lands. In order of urgency: what a teacher is waiting for,
 * the one button that starts a viva, and the chapters to pick up again.
 */
function Home({
  profile,
  classLevel,
}: {
  profile: Profile;
  classLevel: number;
}) {
  const router = useRouter();
  const { colors } = useTheme();
  const setup = useVivaSetup(classLevel);
  const assigned = usePendingAssigned();
  const lastError = useVivaLaunch((state) => state.lastError);
  const recent = useRecentChapters((state) => state.recent);
  const [choosing, setChoosing] = useState(false);

  useEffect(() => {
    void useRecentChapters.getState().load();
  }, []);

  const start = (launch: VivaLaunch) => {
    useVivaLaunch.getState().setLastError(null);
    useVivaLaunch.getState().setLaunch(launch);
    if (launch.kind === "practice")
      useRecentChapters.getState().remember(launch.selection);
    setChoosing(false);
    router.push("/viva");
  };

  const firstName = firstNameOf(profile.name);
  const detail = [
    `Class ${classLevel}`,
    profile.board ? BOARD_LABELS[profile.board] : null,
    profile.school_name,
  ]
    .filter(Boolean)
    .join(" · ");
  // A chapter from another class would offer the wrong book.
  const again = recent
    .filter((entry) => entry.selection.class_level === classLevel)
    .slice(0, RECENT_SHOWN);

  return (
    <Screen tabs edges={["top"]}>
      <View style={styles.top}>
        <View style={styles.greeting}>
          <Text variant="small" tone="muted" numberOfLines={1}>
            {detail}
          </Text>
          <Text variant="display" numberOfLines={2}>
            Hello, {firstName}.
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Your profile and settings"
          hitSlop={4}
          onPress={() => router.push("/profile")}
          style={[styles.avatar, { backgroundColor: colors.muted }]}
        >
          <Text variant="subtitle">{firstName.charAt(0)}</Text>
        </Pressable>
      </View>

      {lastError ? (
        <Notice
          tone="danger"
          onDismiss={() => useVivaLaunch.getState().setLastError(null)}
        >
          Your viva stopped. {lastError}
        </Notice>
      ) : null}

      {assigned.length > 0 ? (
        <View style={styles.section}>
          <Text variant="label" tone="muted">
            From your teacher
          </Text>
          {assigned.slice(0, ASSIGNED_SHOWN).map((assignment) => (
            <AssignedCard
              key={assignment.assignment_id}
              assignment={assignment}
              onAction={() => start({ kind: "assigned", assignment })}
            />
          ))}
          {assigned.length > ASSIGNED_SHOWN ? (
            <Button
              compact
              variant="ghost"
              label={`See all ${assigned.length}`}
              onPress={() => router.push("/groups")}
            />
          ) : null}
        </View>
      ) : null}

      <View style={[styles.hero, { backgroundColor: colors.hero }]}>
        <View style={styles.heroTop}>
          <OrbMark
            size={64}
            color={colors.heroForeground}
            quiet={colors.heroMuted}
            surface={colors.hero}
          />
          <View style={styles.heroText}>
            <Text variant="subtitle" style={{ color: colors.heroForeground }}>
              Talk a chapter through
            </Text>
            <Text variant="small" style={{ color: colors.heroMuted }}>
              A few minutes with your examiner. No marks.
            </Text>
          </View>
        </View>
        {setup.catalog === "failed" ? (
          <Notice
            tone="danger"
            action={{ label: "Try again", onPress: setup.retryCatalog }}
          >
            We couldn&apos;t load your subjects.
          </Notice>
        ) : setup.catalog === "ready" && setup.subjects.length === 0 ? (
          <Notice>There are no subjects for Class {classLevel} yet.</Notice>
        ) : (
          <Button
            variant="ember"
            label="Start a viva"
            icon={
              <Feather name="mic" size={20} color={colors.emberForeground} />
            }
            busy={setup.catalog === "loading"}
            busyLabel="Getting your subjects"
            onPress={() => setChoosing(true)}
          />
        )}
      </View>

      {again.length > 0 ? (
        <View style={styles.section}>
          <Text variant="label" tone="muted">
            Pick up again
          </Text>
          <View style={styles.again}>
            {again.map((entry) => (
              <AgainCard
                key={`${entry.selection.subject_id}/${entry.selection.chapters[0].id}`}
                entry={entry}
                onPress={() =>
                  start({ kind: "practice", selection: entry.selection })
                }
              />
            ))}
          </View>
        </View>
      ) : null}

      {choosing ? (
        <ChapterFlow
          setup={setup}
          visible
          onClose={() => setChoosing(false)}
          onStart={() =>
            setup.resolved &&
            start({ kind: "practice", selection: setup.resolved })
          }
        />
      ) : null}
    </Screen>
  );
}

/** One tap back into a chapter the student has already talked through. */
function AgainCard({
  entry,
  onPress,
}: {
  entry: RecentChapter;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const chapter = entry.selection.chapters[0].name;
  const detail = `${entry.selection.subject_name} · ${DAY.format(new Date(entry.usedAt))}`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Start a viva on ${chapter}`}
      android_ripple={{ color: colors.pill }}
      onPress={onPress}
      style={[styles.againCard, { backgroundColor: colors.card }]}
    >
      <Text variant="heading" numberOfLines={2} style={styles.againTitle}>
        {chapter}
      </Text>
      <Text variant="small" tone="muted" numberOfLines={1}>
        {detail}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  top: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    marginTop: spacing.sm,
  },
  greeting: { flex: 1, gap: spacing.xs },
  avatar: {
    width: MIN_TOUCH_TARGET,
    height: MIN_TOUCH_TARGET,
    borderRadius: MIN_TOUCH_TARGET / 2,
    alignItems: "center",
    justifyContent: "center",
  },
  section: { gap: spacing.sm },
  hero: {
    borderRadius: radius.xl,
    padding: spacing.lg - 2,
    gap: spacing.md + 2,
  },
  heroTop: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  heroText: { flex: 1, gap: spacing.xs },
  again: { flexDirection: "row", gap: spacing.sm + 2 },
  againCard: {
    flex: 1,
    minHeight: 84,
    padding: spacing.md,
    borderRadius: radius.lg,
    overflow: "hidden",
    justifyContent: "space-between",
    gap: spacing.xs,
  },
  againTitle: { fontSize: 15, lineHeight: 21 },
});
