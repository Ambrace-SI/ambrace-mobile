import { Feather } from "@expo/vector-icons";
import { useMemo, useState } from "react";
import {
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";

import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/fields";
import { Sheet } from "@/components/ui/sheet";
import { Text } from "@/components/ui/text";
import { ENTIRE_CHAPTER, validCustomTopic } from "@/lib/curriculum/selection";
import type { VivaSetup } from "@/lib/hooks/use-viva-setup";
import { useTheme } from "@/theme/theme";
import { MIN_TOUCH_TARGET, radius, spacing } from "@/theme/tokens";

const MAX_CUSTOM_TOPICS = 20;

/** One row of a pick-one list. */
function OptionRow({
  label,
  prefix,
  selected,
  onPress,
}: {
  label: string;
  prefix?: string;
  selected: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.option,
        { backgroundColor: pressed || selected ? colors.muted : "transparent" },
      ]}
    >
      {prefix ? (
        <Text variant="small" tone="muted" style={styles.prefix}>
          {prefix}
        </Text>
      ) : null}
      <Text style={styles.optionLabel}>{label}</Text>
      {selected ? (
        <Feather name="check" size={18} color={colors.foreground} />
      ) : null}
    </Pressable>
  );
}

export function SubjectSheet({
  setup,
  visible,
  onClose,
  onPicked,
}: {
  setup: VivaSetup;
  visible: boolean;
  onClose: () => void;
  onPicked: () => void;
}) {
  return (
    <Sheet visible={visible} onClose={onClose} title="Subject">
      <FlatList
        data={setup.subjects}
        keyExtractor={(subject) => subject.id}
        style={styles.list}
        renderItem={({ item }) => (
          <OptionRow
            label={item.name}
            selected={item.id === setup.subject?.id}
            onPress={() => {
              setup.select({ type: "subject", value: item.id });
              onPicked();
            }}
          />
        )}
      />
    </Sheet>
  );
}

export function ChapterSheet({
  setup,
  visible,
  onClose,
}: {
  setup: VivaSetup;
  visible: boolean;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const numbered = useMemo(
    () =>
      setup.chapters.map((chapter, index) => ({ chapter, number: index + 1 })),
    [setup.chapters],
  );
  const needle = query.trim().toLowerCase();
  const matches = needle
    ? numbered.filter(({ chapter }) =>
        chapter.name.toLowerCase().includes(needle),
      )
    : numbered;

  return (
    <Sheet visible={visible} onClose={onClose} title="Chapter">
      {setup.chapters.length > 8 ? (
        <TextField
          label="Find a chapter"
          value={query}
          onChangeText={setQuery}
          autoCorrect={false}
        />
      ) : null}
      <FlatList
        data={matches}
        keyExtractor={({ chapter }) => chapter.id}
        style={styles.list}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={12}
        ListEmptyComponent={<Text tone="muted">No chapter matches that.</Text>}
        renderItem={({ item }) => (
          <OptionRow
            prefix={String(item.number)}
            label={item.chapter.name}
            selected={item.chapter.id === setup.chapter?.id}
            onPress={() => {
              setup.select({ type: "chapter", value: item.chapter.id });
              setQuery("");
              onClose();
            }}
          />
        )}
      />
    </Sheet>
  );
}

function CheckRow({
  label,
  checked,
  onPress,
}: {
  label: string;
  checked: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      onPress={onPress}
      style={styles.option}
    >
      <View
        style={[
          styles.box,
          {
            borderColor: checked ? colors.primary : colors.border,
            backgroundColor: checked ? colors.primary : "transparent",
          },
        ]}
      >
        {checked ? (
          <Feather name="check" size={14} color={colors.primaryForeground} />
        ) : null}
      </View>
      <Text style={styles.optionLabel}>{label}</Text>
    </Pressable>
  );
}

export function TopicsSheet({
  setup,
  visible,
  onClose,
}: {
  setup: VivaSetup;
  visible: boolean;
  onClose: () => void;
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
    <Sheet
      visible={visible}
      onClose={onClose}
      title="Topics"
      description="Stay on the whole chapter, or tick the parts you want to be asked about."
    >
      <ScrollView style={styles.list} keyboardShouldPersistTaps="handled">
        <CheckRow
          label="Whole chapter"
          checked={whole}
          onPress={() =>
            setup.select({
              type: "topic",
              chapterId: chapter.id,
              value: ENTIRE_CHAPTER,
            })
          }
        />
        {chapter.topics.map((topic) => (
          <CheckRow
            key={topic.id}
            label={topic.name}
            checked={chosen.topicIds.includes(topic.id)}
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
          <CheckRow
            key={`custom-${name}`}
            label={name}
            checked
            onPress={() =>
              setup.select({
                type: "remove-custom-topic",
                chapterId: chapter.id,
                value: name,
              })
            }
          />
        ))}
      </ScrollView>
      <View style={styles.addRow}>
        <View style={styles.addField}>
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
      <Button label="Done" onPress={onClose} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  list: { maxHeight: 380, flexGrow: 0 },
  option: {
    minHeight: MIN_TOUCH_TARGET,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm + 4,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
    borderRadius: radius.sm,
  },
  prefix: { width: 24, textAlign: "right" },
  optionLabel: { flex: 1 },
  box: {
    width: 22,
    height: 22,
    borderWidth: 1.5,
    borderRadius: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  addRow: { flexDirection: "row", alignItems: "flex-start", gap: spacing.sm },
  addField: { flex: 1 },
  addButton: { marginTop: 26, minHeight: 52 },
});
