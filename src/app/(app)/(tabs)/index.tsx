import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { AssignedCard } from "@/components/viva/assigned-card";
import {
  ChapterSheet,
  SubjectSheet,
  TopicsSheet,
} from "@/components/viva/choice-sheets";
import { Button } from "@/components/ui/button";
import { Notice, Skeleton } from "@/components/ui/feedback";
import { Screen } from "@/components/ui/screen";
import { Text } from "@/components/ui/text";
import { usePendingAssigned } from "@/lib/groups/use-groups";
import { useMe } from "@/lib/hooks/use-me";
import { useVivaSetup, type VivaSetup } from "@/lib/hooks/use-viva-setup";
import { useVivaLaunch, type VivaLaunch } from "@/lib/viva/launch";
import { useTheme } from "@/theme/theme";
import { MIN_TOUCH_TARGET, radius, spacing } from "@/theme/tokens";
import { BOARD_LABELS, type Profile } from "@/types/profile";

const ASSIGNED_SHOWN = 3;

export default function HomeScreen() {
  const { data: me } = useMe();
  const profile = me?.profile;

  if (!profile || profile.class_level === null) {
    return (
      <Screen>
        <View
          accessibilityRole="progressbar"
          accessibilityLabel="Getting ready"
        >
          <Skeleton style={{ height: 96 }} />
        </View>
        <Skeleton style={{ height: 220 }} />
      </Screen>
    );
  }
  return <Home profile={profile} classLevel={profile.class_level} />;
}

function Home({
  profile,
  classLevel,
}: {
  profile: Profile;
  classLevel: number;
}) {
  const router = useRouter();
  const setup = useVivaSetup(classLevel);
  const assigned = usePendingAssigned();
  const lastError = useVivaLaunch((state) => state.lastError);
  const [sheet, setSheet] = useState<"subject" | "chapter" | "topics" | null>(
    null,
  );

  const start = (launch: VivaLaunch) => {
    useVivaLaunch.getState().setLastError(null);
    useVivaLaunch.getState().setLaunch(launch);
    router.push("/viva");
  };

  const firstName = profile.name.trim().split(/\s+/)[0];
  const detail = [
    `Class ${classLevel}`,
    profile.board ? BOARD_LABELS[profile.board] : null,
    profile.school_name,
  ]
    .filter(Boolean)
    .join(" · ");

  const prompt = setup.chapter
    ? `${setup.chapter.name}. Ready when you are.`
    : setup.subject
      ? `${setup.subject.name} it is. Which chapter shall we talk through?`
      : "What would you like to talk through today?";

  const hint =
    setup.catalog !== "ready"
      ? "Getting your subjects ready."
      : !setup.subject
        ? "Choose a subject to begin."
        : !setup.chapter
          ? "Now choose a chapter."
          : "You'll speak with your examiner. Find a quiet spot; the app will ask for the microphone.";

  return (
    <Screen
      edges={["top"]}
      footer={
        <>
          <Text variant="small" tone="muted" center>
            {hint}
          </Text>
          <Button
            variant="ember"
            label="Start viva"
            disabled={!setup.resolved}
            onPress={() =>
              setup.resolved &&
              start({ kind: "practice", selection: setup.resolved })
            }
          />
        </>
      }
    >
      <View style={styles.greeting}>
        <Text variant="label" tone="muted" numberOfLines={1}>
          {detail}
        </Text>
        <Text variant="display">Hello, {firstName}.</Text>
        <Text tone="muted">{prompt}</Text>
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
            Viva for you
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
              label={`${assigned.length - ASSIGNED_SHOWN} more: see all ${assigned.length}`}
              onPress={() => router.push("/groups")}
            />
          ) : null}
        </View>
      ) : null}

      <View style={styles.section}>
        <Text variant="label" tone="muted">
          Practise a chapter
        </Text>
        <Choices setup={setup} classLevel={classLevel} open={setSheet} />
      </View>

      <SubjectSheet
        setup={setup}
        visible={sheet === "subject"}
        onClose={() => setSheet(null)}
        // Picking a subject leads straight on to its chapters.
        onPicked={() => setSheet("chapter")}
      />
      <ChapterSheet
        setup={setup}
        visible={sheet === "chapter"}
        onClose={() => setSheet(null)}
      />
      <TopicsSheet
        setup={setup}
        visible={sheet === "topics"}
        onClose={() => setSheet(null)}
      />
    </Screen>
  );
}

function Choices({
  setup,
  classLevel,
  open,
}: {
  setup: VivaSetup;
  classLevel: number;
  open: (sheet: "subject" | "chapter" | "topics") => void;
}) {
  const { colors } = useTheme();

  if (setup.catalog === "failed") {
    return (
      <Notice
        tone="danger"
        action={{ label: "Try again", onPress: setup.retryCatalog }}
      >
        We couldn&apos;t load your subjects.
      </Notice>
    );
  }
  if (setup.catalog === "loading") return <Skeleton style={{ height: 180 }} />;
  if (setup.subjects.length === 0) {
    return <Notice>There are no subjects for Class {classLevel} yet.</Notice>;
  }

  const topicCount =
    (setup.chosen?.topicIds.length ?? 0) +
    (setup.chosen?.customTopics.length ?? 0);
  const topicsValue =
    topicCount === 0
      ? "Whole chapter"
      : topicCount === 1
        ? "1 topic"
        : `${topicCount} topics`;

  return (
    <View
      style={[
        styles.choices,
        { backgroundColor: colors.card, borderColor: colors.border },
      ]}
    >
      <ChoiceRow
        label="Subject"
        value={setup.subject?.name ?? "Choose"}
        chosen={Boolean(setup.subject)}
        onPress={() => open("subject")}
      />
      <Divider />
      <ChoiceRow
        label="Chapter"
        value={setup.chapter?.name ?? "Choose a chapter"}
        chosen={Boolean(setup.chapter)}
        disabled={!setup.subject}
        onPress={() => open("chapter")}
      />
      <Divider />
      <ChoiceRow
        label="Topics"
        value={topicsValue}
        chosen={Boolean(setup.chapter)}
        disabled={!setup.chapter}
        onPress={() => open("topics")}
      />
    </View>
  );
}

function Divider() {
  const { colors } = useTheme();
  return (
    <View
      style={{
        height: StyleSheet.hairlineWidth,
        backgroundColor: colors.border,
      }}
    />
  );
}

function ChoiceRow({
  label,
  value,
  chosen,
  disabled,
  onPress,
}: {
  label: string;
  value: string;
  chosen: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value}`}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.choiceRow,
        { opacity: disabled ? 0.45 : pressed ? 0.7 : 1 },
      ]}
    >
      <View style={styles.choiceText}>
        <Text variant="label" tone="muted">
          {label}
        </Text>
        <Text
          variant="heading"
          tone={chosen ? "default" : "muted"}
          numberOfLines={2}
        >
          {value}
        </Text>
      </View>
      <Feather name="chevron-right" size={20} color={colors.mutedForeground} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  greeting: { gap: spacing.xs, marginTop: spacing.md },
  section: { gap: spacing.sm, marginTop: spacing.sm },
  choices: { borderWidth: 1, borderRadius: radius.lg, overflow: "hidden" },
  choiceRow: {
    minHeight: MIN_TOUCH_TARGET + 20,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 4,
  },
  choiceText: { flex: 1, gap: 2 },
});
