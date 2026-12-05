import { Feather } from "@expo/vector-icons";
import { type Href, useRouter } from "expo-router";
import { useMemo, useState } from "react";
import {
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { OrbMark } from "@/components/app/orb-mark";
import { Button } from "@/components/ui/button";
import { Notice, Skeleton, toast } from "@/components/ui/feedback";
import { TextField } from "@/components/ui/fields";
import { ConfirmSheet, Sheet } from "@/components/ui/sheet";
import { Text } from "@/components/ui/text";
import { reportPath } from "@/lib/auth/routes";
import {
  describeViva,
  searchVivas,
  type VivaRow,
} from "@/lib/history/describe";
import {
  useDeleteViva,
  useHistory,
  useRenameViva,
} from "@/lib/hooks/use-history";
import { useTabBarSpace } from "@/components/app/tab-bar";
import { useTheme } from "@/theme/theme";
import { MIN_TOUCH_TARGET, radius, spacing } from "@/theme/tokens";

const TITLE_MAX = 200;
/** Below this many vivas, a search box is clutter. */
const SEARCH_FROM = 6;

type Action = { kind: "menu" | "rename" | "delete"; row: VivaRow };

/** Every viva the student has taken, newest first. Finished ones open their report. */
export default function HistoryScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const barSpace = useTabBarSpace();
  const history = useHistory();
  const rename = useRenameViva();
  const remove = useDeleteViva();
  const [typed, setTyped] = useState("");
  const [action, setAction] = useState<Action | null>(null);
  const [draft, setDraft] = useState("");
  const [pulled, setPulled] = useState(false);

  const vivas = history.data;
  const rows = useMemo(() => {
    const all = vivas ?? [];
    return (typed.trim() ? searchVivas(all, typed) : all).map((viva) =>
      describeViva(viva),
    );
  }, [vivas, typed]);

  const open = (row: VivaRow) => {
    if (row.hasReport) router.push(`${reportPath(row.id)}?from=vivas` as Href);
    else if (row.whyNoReport) toast.info(row.whyNoReport);
  };

  const saveName = () => {
    if (action?.kind !== "rename") return;
    const title = draft.trim();
    setAction(null);
    if (!title || title === action.row.title) return;
    rename.mutate(
      { id: action.row.id, title },
      { onError: () => toast.error("Couldn't rename that viva. Try again.") },
    );
  };

  const confirmDelete = () => {
    if (action?.kind !== "delete") return;
    const { id } = action.row;
    setAction(null);
    remove.mutate(id, {
      onError: () => toast.error("Couldn't delete that viva. Try again."),
    });
  };

  const header = (
    <View style={styles.header}>
      <Text variant="display" accessibilityRole="header">
        Your vivas
      </Text>
      {(vivas?.length ?? 0) >= SEARCH_FROM || typed ? (
        <TextField
          label="Search your vivas"
          placeholder="Electricity"
          value={typed}
          onChangeText={setTyped}
          autoCorrect={false}
          returnKeyType="search"
        />
      ) : null}
    </View>
  );

  const empty = history.isPending ? (
    <View
      style={styles.gap}
      accessibilityRole="progressbar"
      accessibilityLabel="Loading your vivas"
    >
      <Skeleton />
      <Skeleton />
      <Skeleton />
    </View>
  ) : history.isError ? (
    <Notice
      tone="danger"
      action={{ label: "Try again", onPress: () => void history.refetch() }}
    >
      We couldn&apos;t load your vivas. Check your connection and try again.
    </Notice>
  ) : typed.trim() ? (
    <Text tone="muted">
      {history.hasNextPage
        ? "No match in the vivas loaded so far."
        : "No viva matches that."}
    </Text>
  ) : (
    <View style={styles.empty}>
      <OrbMark
        size={72}
        color={colors.foreground}
        quiet={colors.mutedForeground}
        surface={colors.background}
      />
      <Text tone="muted" center>
        Your reports collect here after each viva, so you can see how
        you&apos;re improving.
      </Text>
      <Button
        label="Start your first viva"
        onPress={() => router.navigate("/")}
      />
    </View>
  );

  // "This week" and "Earlier" are only worth saying when the list has both.
  const grouped =
    !typed.trim() &&
    rows.some((row) => row.recent) &&
    rows.some((row) => !row.recent);

  const footer = history.hasNextPage ? (
    <Button
      compact
      variant="ghost"
      label={
        history.isFetchNextPageError
          ? "Couldn't load more. Try again"
          : typed.trim()
            ? "Load older vivas to search"
            : "Show older vivas"
      }
      busy={history.isFetchingNextPage}
      busyLabel="Loading"
      onPress={() => void history.fetchNextPage()}
    />
  ) : undefined;

  return (
    <SafeAreaView
      edges={["top"]}
      style={[styles.flex, { backgroundColor: colors.background }]}
    >
      <FlatList
        data={rows}
        keyExtractor={(row) => row.id}
        contentContainerStyle={[styles.content, { paddingBottom: barSpace }]}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        ListFooterComponent={footer}
        refreshControl={
          <RefreshControl
            refreshing={pulled}
            tintColor={colors.foreground}
            onRefresh={() => {
              setPulled(true);
              void history.refetch().finally(() => setPulled(false));
            }}
          />
        }
        renderItem={({ item, index }) => (
          <>
            {grouped && item.recent !== rows[index - 1]?.recent ? (
              <Text
                variant="label"
                tone="muted"
                accessibilityRole="header"
                style={index > 0 && styles.later}
              >
                {item.recent ? "This week" : "Earlier"}
              </Text>
            ) : null}
            <View style={[styles.row, { backgroundColor: colors.card }]}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${item.title}, ${item.detail}`}
                accessibilityHint={
                  item.hasReport ? "Opens the report" : undefined
                }
                android_ripple={{ color: colors.pill }}
                onPress={() => open(item)}
                onLongPress={() => setAction({ kind: "menu", row: item })}
                style={styles.rowMain}
              >
                <Text variant="heading" numberOfLines={2}>
                  {item.title}
                </Text>
                <Text variant="small" tone="muted">
                  {item.detail}
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`More options for ${item.title}`}
                onPress={() => setAction({ kind: "menu", row: item })}
                style={styles.more}
              >
                <Feather
                  name="more-vertical"
                  size={20}
                  color={colors.mutedForeground}
                />
              </Pressable>
            </View>
          </>
        )}
      />

      <Sheet
        visible={action?.kind === "menu"}
        onClose={() => setAction(null)}
        title={action?.row.title ?? ""}
      >
        <Button
          variant="secondary"
          label="Rename"
          onPress={() => {
            if (!action) return;
            setDraft(action.row.title);
            setAction({ kind: "rename", row: action.row });
          }}
        />
        <Button
          variant="danger"
          label="Delete"
          onPress={() =>
            action && setAction({ kind: "delete", row: action.row })
          }
        />
      </Sheet>

      <Sheet
        visible={action?.kind === "rename"}
        onClose={() => setAction(null)}
        title="Rename this viva"
      >
        <TextField
          label="Name"
          value={draft}
          onChangeText={setDraft}
          maxLength={TITLE_MAX}
          autoFocus
          selectTextOnFocus
          returnKeyType="done"
          onSubmitEditing={saveName}
        />
        <Button label="Save" disabled={!draft.trim()} onPress={saveName} />
        <Button
          variant="ghost"
          label="Cancel"
          onPress={() => setAction(null)}
        />
      </Sheet>

      <ConfirmSheet
        visible={action?.kind === "delete"}
        onClose={() => setAction(null)}
        title="Delete this viva?"
        description={`“${action?.row.title ?? ""}” and its report will be removed for good.`}
        confirmLabel="Delete"
        destructive
        onConfirm={confirmDelete}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: spacing.lg, gap: spacing.sm + 4, flexGrow: 1 },
  header: { gap: spacing.md, marginTop: spacing.md, marginBottom: spacing.xs },
  gap: { gap: spacing.sm + 4 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: radius.lg,
    overflow: "hidden",
  },
  later: { marginTop: spacing.md },
  empty: { alignItems: "stretch", gap: spacing.md, marginTop: spacing.lg },
  rowMain: {
    flex: 1,
    gap: 2,
    minHeight: MIN_TOUCH_TARGET + 16,
    justifyContent: "center",
    paddingLeft: spacing.md,
    paddingVertical: spacing.sm + 4,
  },
  more: {
    width: MIN_TOUCH_TARGET,
    height: MIN_TOUCH_TARGET + 16,
    alignItems: "center",
    justifyContent: "center",
  },
});
