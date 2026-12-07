import { type ComponentRef, useRef } from "react";
import { ScrollView, StyleSheet, View } from "react-native";

import { Text } from "@/components/ui/text";
import type { Transcript } from "@/lib/store/viva-store";
import { spacing } from "@/theme/tokens";

/** How close to the bottom still counts as "following the conversation". */
const FOLLOW_WITHIN = 32;

/**
 * What is being said, as it is said. Captions for a spoken conversation, not
 * a chat: no bubbles, just the words and who said them. The newest line stays
 * in view unless the student scrolls up to re-read.
 */
export function LiveCaptions({
  transcripts,
}: {
  transcripts: readonly Transcript[];
}) {
  const viewport = useRef<ComponentRef<typeof ScrollView>>(null);
  const following = useRef(true);
  const lines = transcripts.filter((entry) => entry.text.trim());

  if (lines.length === 0) {
    return (
      <Text variant="small" tone="muted" center>
        What you and your examiner say will appear here.
      </Text>
    );
  }

  return (
    <ScrollView
      ref={viewport}
      accessibilityLabel="Conversation"
      style={styles.viewport}
      contentContainerStyle={styles.lines}
      showsVerticalScrollIndicator={false}
      scrollEventThrottle={64}
      onScroll={({
        nativeEvent: { contentOffset, contentSize, layoutMeasurement },
      }) => {
        following.current =
          contentSize.height - contentOffset.y - layoutMeasurement.height <
          FOLLOW_WITHIN;
      }}
      onContentSizeChange={() => {
        if (following.current)
          viewport.current?.scrollToEnd({ animated: true });
      }}
    >
      {lines.map((entry) => {
        const student = entry.role === "user";
        return (
          <View key={entry.id} style={styles.line}>
            <Text variant="label" tone={student ? "ember" : "muted"}>
              {student ? "You" : "Examiner"}
            </Text>
            <Text tone={student ? "default" : "muted"} style={styles.words}>
              {entry.text}
            </Text>
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  viewport: { flexGrow: 0 },
  lines: { gap: spacing.md + 4 },
  line: { gap: spacing.xs },
  words: { fontSize: 18, lineHeight: 27 },
});
