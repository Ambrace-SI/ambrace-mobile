import { Feather } from "@expo/vector-icons";
import { useMemo, useState } from "react";
import {
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/fields";
import { Text } from "@/components/ui/text";
import { ENTIRE_CHAPTER, validCustomTopic } from "@/lib/curriculum/selection";
import type { VivaSetup } from "@/lib/hooks/use-viva-setup";
import { useTheme } from "@/theme/theme";
import { MIN_TOUCH_TARGET, radius, spacing } from "@/theme/tokens";

const MAX_CUSTOM_TOPICS = 20;
const SEARCH_FROM = 9;

type Step = "subject" | "chapter" | "topics";
const STEPS: readonly Step[] = ["subject", "chapter", "topics"];

/**
 * Choosing what a viva is about, one question at a time: subject, then
 * chapter, then the whole chapter or parts of it. Each answer leads to the
 * next, and the only way to start is at the end, once the choice is complete.
 */
export function ChapterFlow({
  setup,
  visible,
  onClose,
  onStart,
}: {
  setup: VivaSetup;
  visible: boolean;
  onClose: () => void;
  onStart: () => void;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState<Step>("subject");
  const index = STEPS.indexOf(step);

  const back = () => (index === 0 ? onClose() : setStep(STEPS[index - 1]));

  return (
    <Modal
      visible={visible}
      animationType="slide"
      statusBarTranslucent
      onRequestClose={back}
    >
      {/* The keyboard padding replaces any bottom padding on its own view, so
          the safe-area padding sits on the view inside it. */}
      <KeyboardAvoidingView
        behavior="padding"
        style={[styles.flex, { backgroundColor: colors.background }]}
      >
        <View
          style={[
            styles.frame,
            {
              paddingTop: insets.top + spacing.sm,
              paddingBottom: insets.bottom + spacing.md,
            },
          ]}
        >
          <View style={styles.top}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={index === 0 ? "Close" : "Back"}
              hitSlop={8}
              onPress={back}
              style={styles.topButton}
            >
              <Feather
                name={index === 0 ? "x" : "arrow-left"}
                size={24}
                color={colors.foreground}
              />
            </Pressable>
            <View
              accessibilityRole="progressbar"
              accessibilityLabel={`Step ${index + 1} of ${STEPS.length}`}
              style={styles.progress}
            >
              {STEPS.map((name, at) => (
                <View
                  key={name}
                  style={[
                    styles.segment,
                    {
                      backgroundColor:
                        at <= index ? colors.foreground : colors.border,
                    },
                  ]}
                />
              ))}
            </View>
            <Text variant="small" tone="muted">
              {index + 1} of {STEPS.length}
            </Text>
          </View>

          {step === "subject" ? (
            <SubjectStep setup={setup} onPicked={() => setStep("chapter")} />
          ) : step === "chapter" ? (
            <ChapterStep setup={setup} onPicked={() => setStep("topics")} />
          ) : (
            <TopicsStep setup={setup} onStart={onStart} />
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function SubjectStep({
  setup,
  onPicked,
}: {
  setup: VivaSetup;
  onPicked: () => void;
}) {
  const { colors } = useTheme();
  // Two tiles a row split long subject names mid-word once text is enlarged.
  const { fontScale } = useWindowDimensions();
  return (
    <ScrollView
      contentContainerStyle={styles.step}
      showsVerticalScrollIndicator={false}
    >
      <Text variant="display">Which subject today?</Text>
      <View accessibilityRole="radiogroup" style={styles.tiles}>
        {setup.subjects.map((subject) => {
          const selected = subject.id === setup.subject?.id;
          const count = subject.chapters.length;
          return (
            <Pressable
              key={subject.id}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              accessibilityLabel={`${subject.name}, ${count} chapters`}
              android_ripple={{ color: colors.pill }}
              onPress={() => {
                setup.select({ type: "subject", value: subject.id });
                onPicked();
              }}
              style={[
                styles.tile,
                fontScale > 1.3 && styles.wideTile,
                {
                  backgroundColor: selected ? colors.primary : colors.card,
                },
              ]}
            >
              <Text
                variant="subtitle"
                numberOfLines={3}
                style={selected && { color: colors.primaryForeground }}
              >
                {subject.name}
              </Text>
              <Text
                variant="small"
                tone="muted"
                style={selected && { color: colors.primaryForeground }}
              >
                {count === 1 ? "1 chapter" : `${count} chapters`}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </ScrollView>
  );
}

function ChapterStep({
  setup,
  onPicked,
}: {
  setup: VivaSetup;
  onPicked: () => void;
}) {
  const { colors } = useTheme();
  const [query, setQuery] = useState("");
  const numbered = useMemo(
    () => setup.chapters.map((chapter, at) => ({ chapter, number: at + 1 })),
    [setup.chapters],
  );
  const needle = query.trim().toLowerCase();
  const matches = needle
    ? numbered.filter(({ chapter }) =>
        chapter.name.toLowerCase().includes(needle),
      )
    : numbered;

  return (
    <FlatList
      data={matches}
      keyExtractor={({ chapter }) => chapter.id}
      contentContainerStyle={styles.list}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      initialNumToRender={12}
      ListHeaderComponent={
        <View style={styles.heading}>
          <Text variant="label" tone="muted">
            {setup.subject?.name}
          </Text>
          <Text variant="display">Which chapter?</Text>
          {setup.chapters.length >= SEARCH_FROM ? (
            <TextField
              label="Find a chapter"
              value={query}
              onChangeText={setQuery}
              autoCorrect={false}
              returnKeyType="search"
            />
          ) : null}
        </View>
      }
      ListEmptyComponent={<Text tone="muted">No chapter matches that.</Text>}
      renderItem={({ item, index: at }) => {
        const selected = item.chapter.id === setup.chapter?.id;
        return (
          <Pressable
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            accessibilityLabel={`Chapter ${item.number}, ${item.chapter.name}`}
            android_ripple={{ color: colors.pill }}
            onPress={() => {
              setup.select({ type: "chapter", value: item.chapter.id });
              setQuery("");
              onPicked();
            }}
            style={[
              styles.chapter,
              { backgroundColor: colors.card },
              at === 0 && styles.firstRow,
              at === matches.length - 1 && styles.lastRow,
            ]}
          >
            <Text variant="small" tone="muted" style={styles.number}>
              {item.number}
            </Text>
            <Text style={styles.chapterName}>{item.chapter.name}</Text>
            <Feather
              name={selected ? "check" : "chevron-right"}
              size={18}
              color={selected ? colors.foreground : colors.mutedForeground}
            />
          </Pressable>
        );
      }}
      ItemSeparatorComponent={() => (
        <View style={[styles.rule, { backgroundColor: colors.rule }]} />
      )}
    />
  );
}

function Chip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      style={[
        styles.chip,
        { backgroundColor: selected ? colors.primary : colors.card },
      ]}
    >
      <Text
        style={{
          color: selected ? colors.primaryForeground : colors.foreground,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

function TopicsStep({
  setup,
  onStart,
}: {
  setup: VivaSetup;
  onStart: () => void;
}) {
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const { chapter, chosen } = setup;
  if (!chapter || !chosen) return null;

  const whole =
    chosen.topicIds.length === 0 && chosen.customTopics.length === 0;

  const add = () => {
    const name = draft.trim();
    if (!name) return;
    if (!validCustomTopic(name)) {
      setError("Keep a topic to one line of 100 characters or fewer.");
      return;
    }
    if (chosen.customTopics.length >= MAX_CUSTOM_TOPICS) {
      setError("You can add up to 20 topics of your own.");
      return;
    }
    setup.select({ type: "custom-topic", chapterId: chapter.id, value: name });
    setDraft("");
    setError(null);
  };

  return (
    <>
      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.step}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.heading}>
          <Text variant="label" tone="muted" numberOfLines={2}>
            {setup.subject?.name} · {chapter.name}
          </Text>
          <Text variant="display">All of it, or a part?</Text>
        </View>
        <View style={styles.chips}>
          <Chip
            label="Whole chapter"
            selected={whole}
            onPress={() =>
              setup.select({
                type: "topic",
                chapterId: chapter.id,
                value: ENTIRE_CHAPTER,
              })
            }
          />
          {chapter.topics.map((topic) => (
            <Chip
              key={topic.id}
              label={topic.name}
              selected={chosen.topicIds.includes(topic.id)}
              onPress={() =>
                setup.select({
                  type: "topic",
                  chapterId: chapter.id,
                  value: topic.id,
                })
              }
            />
          ))}
          {chosen.customTopics.map((name) => (
            <Chip
              key={`custom-${name}`}
              label={name}
              selected
              onPress={() =>
                setup.select({
                  type: "remove-custom-topic",
                  chapterId: chapter.id,
                  value: name,
                })
              }
            />
          ))}
        </View>
        <View style={styles.addRow}>
          <View style={styles.flex}>
            <TextField
              label="Add a topic of your own"
              value={draft}
              onChangeText={(text) => {
                setDraft(text);
                setError(null);
              }}
              error={error}
              maxLength={120}
              returnKeyType="done"
              onSubmitEditing={add}
              submitBehavior="submit"
            />
          </View>
          <Button
            compact
            variant="secondary"
            label="Add"
            disabled={!draft.trim()}
            onPress={add}
            style={styles.addButton}
          />
        </View>
      </ScrollView>
      <View style={styles.footer}>
        <Text variant="small" tone="muted" center>
          You&apos;ll speak with your examiner. Find a quiet spot.
        </Text>
        <Button
          variant="ember"
          label="Start viva"
          disabled={!setup.resolved}
          onPress={onStart}
        />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  frame: { flex: 1, paddingHorizontal: spacing.md + 4 },
  top: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm + 4,
    minHeight: MIN_TOUCH_TARGET,
  },
  topButton: {
    width: MIN_TOUCH_TARGET,
    height: MIN_TOUCH_TARGET,
    marginLeft: -12,
    alignItems: "center",
    justifyContent: "center",
  },
  progress: { flex: 1, flexDirection: "row", gap: 6 },
  segment: { flex: 1, height: 4, borderRadius: 2 },
  step: { paddingTop: spacing.lg, paddingBottom: spacing.lg, gap: spacing.md },
  // Rows of one list sit flush; only the hairline separates them.
  list: { paddingTop: spacing.lg, paddingBottom: spacing.lg },
  heading: { gap: spacing.xs, marginBottom: spacing.md },
  tiles: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm + 2,
    marginTop: spacing.sm,
  },
  wideTile: { flexBasis: "100%" },
  tile: {
    flexBasis: "47%",
    flexGrow: 1,
    minHeight: 112,
    padding: spacing.md,
    borderRadius: radius.lg,
    overflow: "hidden",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  chapter: {
    minHeight: 60,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm + 4,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
  },
  firstRow: {
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
  },
  lastRow: {
    borderBottomLeftRadius: radius.lg,
    borderBottomRightRadius: radius.lg,
  },
  rule: { height: StyleSheet.hairlineWidth },
  number: { width: 24 },
  chapterName: { flex: 1 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm + 2 },
  chip: {
    minHeight: MIN_TOUCH_TARGET,
    paddingHorizontal: spacing.md + 2,
    borderRadius: radius.pill,
    justifyContent: "center",
  },
  addRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  addButton: { marginTop: 26, minHeight: 52 },
  footer: { gap: spacing.sm, paddingTop: spacing.sm },
});
