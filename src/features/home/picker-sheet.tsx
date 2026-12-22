import { useState } from "react";
import { FlatList, StyleSheet, View } from "react-native";

import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/feedback";
import { TextField } from "@/components/ui/fields";
import { Icon } from "@/components/ui/icon";
import { IconKey } from "@/components/ui/icon-key";
import type { IconName } from "@/components/ui/icon-paths";
import { Keycap } from "@/components/ui/keycap";
import { OptionKey } from "@/components/ui/option-key";
import { Sheet } from "@/components/ui/sheet";
import { StartKey } from "@/components/ui/start-key";
import { Text } from "@/components/ui/text";
import { ENTIRE_CHAPTER, validCustomTopic } from "@/lib/curriculum/selection";
import { subjectIcon } from "@/lib/curriculum/subject-icon";
import type { VivaSetup } from "@/lib/hooks/use-viva-setup";
import { useTheme } from "@/theme/theme";
import { fonts, radius, spacing } from "@/theme/tokens";

import {
  ENTIRE_CHAPTER_LABEL,
  type Step,
  STEP_LABELS,
  STEP_TITLES,
  STEPS,
} from "./home-view";

const MAX_CUSTOM_TOPICS = 20;
/** Below this many chapters, a search box is clutter. */
const SEARCH_FROM = 9;

type Option = {
  id: string;
  title: string;
  subtitle?: string;
  icon: IconName;
  selected: boolean;
  onPress: () => void;
};

const count = (n: number, one: string) =>
  n === 1 ? `1 ${one}` : `${n} ${one}s`;

/**
 * Choosing what a viva is about, in one sheet with three steps. A subject
 * leads to its chapters, a chapter to its topics (the entire chapter unless
 * narrowed), and the topic step ends with the key that starts the viva.
 */
export function PickerSheet({
  setup,
  step,
  onStep,
  onClose,
  onStart,
}: {
  setup: VivaSetup;
  /** The step shown; null keeps the sheet closed. */
  step: Step | null;
  onStep: (step: Step) => void;
  onClose: () => void;
  /** Start the viva with what is chosen. */
  onStart: () => void;
}) {
  const { colors } = useTheme();
  const [query, setQuery] = useState("");
  const shown = step ?? "subject";
  const index = STEPS.indexOf(shown);
  const { subject, chapter, chosen } = setup;
  const open: Record<Step, boolean> = {
    subject: true,
    chapter: Boolean(subject),
    topic: Boolean(chapter),
  };

  const go = (next: Step) => {
    setQuery("");
    onStep(next);
  };
  const close = () => {
    setQuery("");
    onClose();
  };

  let options: Option[] = [];
  if (shown === "subject") {
    options = setup.subjects.map((item) => ({
      id: item.id,
      title: item.name,
      icon: subjectIcon(item.id),
      selected: item.id === subject?.id,
      onPress: () => {
        setup.select({ type: "subject", value: item.id });
        go("chapter");
      },
    }));
  } else if (shown === "chapter") {
    const needle = query.trim().toLowerCase();
    options = setup.chapters
      .filter((item) => !needle || item.name.toLowerCase().includes(needle))
      .map((item) => ({
        id: item.id,
        title: item.name,
        subtitle: item.topics.length
          ? count(item.topics.length, "topic")
          : undefined,
        icon: "auto_stories",
        selected: item.id === chapter?.id,
        onPress: () => {
          setup.select({ type: "chapter", value: item.id });
          go("topic");
        },
      }));
  } else if (chapter && chosen) {
    const pick = (value: string) =>
      setup.select({ type: "topic", chapterId: chapter.id, value });
    options = [
      {
        id: ENTIRE_CHAPTER,
        title: ENTIRE_CHAPTER_LABEL,
        subtitle: "Every topic in the chapter",
        icon: "library_books",
        selected:
          chosen.topicIds.length === 0 && chosen.customTopics.length === 0,
        onPress: () => pick(ENTIRE_CHAPTER),
      },
      ...chapter.topics.map((topic) => ({
        id: topic.id,
        title: topic.name,
        icon: "adjust" as const,
        selected: chosen.topicIds.includes(topic.id),
        onPress: () => pick(topic.id),
      })),
      ...chosen.customTopics.map((name) => ({
        id: `custom-${name}`,
        title: name,
        subtitle: "Your own topic. Tap to remove",
        icon: "edit" as const,
        selected: true,
        onPress: () =>
          setup.select({
            type: "remove-custom-topic",
            chapterId: chapter.id,
            value: name,
          }),
      })),
    ];
  }

  const header = (
    <View style={styles.header}>
      <View style={styles.titleRow}>
        <IconKey
          icon="arrow_back"
          size={48}
          accessibilityLabel={index === 0 ? "Close" : "Back"}
          onPress={() => (index === 0 ? close() : go(STEPS[index - 1]))}
        />
        <Text accessibilityRole="header" style={styles.title}>
          {STEP_TITLES[shown]}
        </Text>
        <Text variant="small" tone="muted">
          {index + 1} of {STEPS.length}
        </Text>
      </View>
      <View accessibilityRole="tablist" style={styles.steps}>
        {STEPS.map((name) => (
          <Keycap
            key={name}
            accessibilityRole="tab"
            accessibilityLabel={STEP_LABELS[name]}
            selected={name === shown}
            disabled={!open[name]}
            onPress={() => go(name)}
            style={styles.step}
          >
            <Text
              tone={open[name] ? "default" : "muted"}
              maxFontSizeMultiplier={1.3}
              style={styles.stepLabel}
            >
              {STEP_LABELS[name]}
            </Text>
            {name === shown ? (
              <View
                style={[styles.current, { backgroundColor: colors.foreground }]}
              />
            ) : null}
          </Keycap>
        ))}
      </View>
    </View>
  );

  return (
    <Sheet
      visible={step !== null}
      onClose={close}
      title={STEP_TITLES[shown]}
      header={header}
    >
      <FlatList
        // A new list per step, so each one opens at its top.
        key={shown}
        data={options}
        keyExtractor={(option) => option.id}
        style={styles.list}
        contentContainerStyle={styles.options}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        initialNumToRender={10}
        ListHeaderComponent={
          shown === "chapter" && setup.chapters.length >= SEARCH_FROM ? (
            <TextField
              label="Find a chapter"
              value={query}
              onChangeText={setQuery}
              autoCorrect={false}
              returnKeyType="search"
            />
          ) : undefined
        }
        ListEmptyComponent={
          shown === "chapter" && setup.chaptersFailed ? (
            <Notice
              tone="danger"
              action={{ label: "Try again", onPress: setup.retryCatalog }}
            >
              We couldn&apos;t load the chapters.
            </Notice>
          ) : (
            <Text tone="muted">
              {shown === "chapter" && setup.chaptersLoading
                ? "Loading chapters…"
                : shown === "chapter" && query.trim()
                  ? "No chapter matches that."
                  : "Nothing to choose here yet."}
            </Text>
          )
        }
        ListFooterComponent={
          shown === "topic" && chapter && chosen ? (
            <OwnTopic
              full={chosen.customTopics.length >= MAX_CUSTOM_TOPICS}
              onAdd={(value) =>
                setup.select({
                  type: "custom-topic",
                  chapterId: chapter.id,
                  value,
                })
              }
            />
          ) : undefined
        }
        renderItem={({ item }) => (
          <OptionKey
            title={item.title}
            subtitle={item.subtitle}
            selected={item.selected}
            onPress={item.onPress}
            leading={
              <Icon name={item.icon} size={22} color={colors.mutedForeground} />
            }
          />
        )}
      />
      {shown === "topic" ? (
        <StartKey
          accessibilityLabel="Start viva"
          disabled={!chosen}
          onPress={() => {
            setQuery("");
            onStart();
          }}
        />
      ) : null}
    </Sheet>
  );
}

/** A topic the book's list does not have, typed by the student. */
function OwnTopic({
  full,
  onAdd,
}: {
  full: boolean;
  onAdd: (name: string) => void;
}) {
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);

  const add = () => {
    const name = draft.trim();
    if (!name) return;
    if (!validCustomTopic(name)) {
      setError("Keep a topic to one line of 100 characters or fewer.");
      return;
    }
    if (full) {
      setError("You can add up to 20 topics of your own.");
      return;
    }
    onAdd(name);
    setDraft("");
    setError(null);
  };

  return (
    <View style={styles.own}>
      <View style={styles.ownField}>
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
        style={styles.ownAdd}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  header: { gap: spacing.md },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  title: {
    flex: 1,
    fontFamily: fonts.headingRegular,
    fontSize: 20,
    lineHeight: 26,
  },
  steps: { flexDirection: "row", gap: 10 },
  step: { flex: 1, height: 48 },
  stepLabel: { fontFamily: fonts.bodySemiBold, fontSize: 13, lineHeight: 18 },
  // A short bar under the current step: the pressed look alone is faint in dark.
  current: {
    position: "absolute",
    bottom: 7,
    width: 16,
    height: 3,
    borderRadius: radius.pill,
  },
  // The keys' shadows need room inside the list's own edges.
  list: { margin: -spacing.sm, flexGrow: 0 },
  options: { padding: spacing.sm, gap: 10 },
  own: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  ownField: { flex: 1 },
  ownAdd: { marginTop: 26, minHeight: 52 },
});
