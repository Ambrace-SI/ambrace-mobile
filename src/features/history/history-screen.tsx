import { type Href, useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { FlatList, RefreshControl, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { MarkLoader } from "@/components/brand/mark-loader";
import { Button } from "@/components/ui/button";
import { Skeleton, StatePanel, toast } from "@/components/ui/feedback";
import { TextField } from "@/components/ui/fields";
import { Icon } from "@/components/ui/icon";
import { IconKey } from "@/components/ui/icon-key";
import { OptionKey } from "@/components/ui/option-key";
import { ConfirmSheet, Sheet, SheetActions } from "@/components/ui/sheet";
import { StartKey } from "@/components/ui/start-key";
import { Text } from "@/components/ui/text";
import { Tray } from "@/components/ui/tray";
import { Dial } from "@/features/home/dial";
import { reportPath } from "@/lib/auth/routes";
import {
  describeViva,
  searchVivas,
  type VivaRow as Row,
} from "@/lib/history/describe";
import {
  useDeleteViva,
  useHistory,
  useRenameViva,
} from "@/lib/hooks/use-history";
import { useTheme } from "@/theme/theme";
import { fonts, spacing } from "@/theme/tokens";

import { sectionsOf } from "./sections";
import { VivaRow } from "./viva-row";

const TITLE_MAX = 200;
/** Below this many vivas, a search key is clutter. */
const SEARCH_FROM = 6;
const SKELETON_ROWS = 5;
const EMPTY_DIAL = 148;

type Action = { kind: "menu" | "rename" | "delete"; row: Row };

/**
 * Every viva the student has taken, newest first, under "This week" and then
 * one heading per month. Finished ones open their report.
 */
export function HistoryScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const history = useHistory();
  const rename = useRenameViva();
  const remove = useDeleteViva();
  const [searching, setSearching] = useState(false);
  const [typed, setTyped] = useState("");
  const [action, setAction] = useState<Action | null>(null);
  const [draft, setDraft] = useState("");
  const [pulled, setPulled] = useState(false);

  const vivas = history.data;
  const wanted = searching ? typed.trim() : "";
  const sections = useMemo(() => {
    const all = vivas ?? [];
    return sectionsOf(
      (wanted ? searchVivas(all, wanted) : all).map((viva) =>
        describeViva(viva),
      ),
    );
  }, [vivas, wanted]);

  const goBack = () =>
    router.canGoBack() ? router.back() : router.replace("/");

  const open = (row: Row) => {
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

  const loadOlder = () => {
    if (history.hasNextPage && !history.isFetchingNextPage)
      void history.fetchNextPage();
  };

  const empty = history.isPending ? (
    <View
      style={styles.skeletons}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="Loading your vivas"
    >
      {Array.from({ length: SKELETON_ROWS }, (_, index) => (
        <Skeleton key={index} />
      ))}
    </View>
  ) : history.isError ? (
    <StatePanel
      title="We couldn't load your vivas"
      body="Check your connection and try again."
      action={{ label: "Try again", onPress: () => void history.refetch() }}
    />
  ) : wanted ? (
    <Text tone="muted" style={styles.noMatch}>
      {history.hasNextPage
        ? "No match in the vivas loaded so far."
        : "No viva matches that."}
    </Text>
  ) : (
    <View style={styles.empty}>
      <Dial awake={false} size={EMPTY_DIAL} />
      <View style={styles.emptyText}>
        <Text variant="subtitle" center>
          Your vivas will appear here
        </Text>
        <Text tone="muted" center>
          Each one keeps its report, so you can see how you&apos;re improving.
        </Text>
      </View>
      <View style={styles.emptyKey}>
        <StartKey
          accessibilityLabel="Start a viva, goes to Home"
          onPress={() => router.navigate("/")}
        />
      </View>
    </View>
  );

  const footer = history.isFetchingNextPage ? (
    <View style={styles.foot}>
      <MarkLoader label="Loading older vivas" size={32} />
    </View>
  ) : history.hasNextPage ? (
    <Button
      compact
      variant="ghost"
      label={
        history.isFetchNextPageError
          ? "Couldn't load more. Try again"
          : wanted
            ? "Load older vivas to search"
            : "Show older vivas"
      }
      onPress={loadOlder}
    />
  ) : undefined;

  return (
    <SafeAreaView
      edges={["top", "bottom"]}
      style={[styles.flex, { backgroundColor: colors.ground }]}
    >
      <View style={styles.bar}>
        <IconKey icon="arrow_back" accessibilityLabel="Back" onPress={goBack} />
        <Text accessibilityRole="header" numberOfLines={1} style={styles.title}>
          Your vivas
        </Text>
        {(vivas?.length ?? 0) >= SEARCH_FROM || searching ? (
          <IconKey
            icon={searching ? "close" : "search"}
            accessibilityLabel={
              searching ? "Close search" : "Search your vivas"
            }
            selected={searching}
            onPress={() => {
              setSearching(!searching);
              setTyped("");
            }}
          />
        ) : null}
      </View>
      {searching ? (
        <View style={styles.search}>
          <TextField
            label="Search your vivas"
            placeholder="Electricity"
            value={typed}
            onChangeText={setTyped}
            autoFocus
            autoCorrect={false}
            returnKeyType="search"
          />
        </View>
      ) : null}

      <FlatList
        data={sections}
        keyExtractor={(section) => section.title}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={empty}
        ListFooterComponent={footer}
        // A failed page waits for the student to ask again, not for a scroll.
        onEndReached={history.isFetchNextPageError ? undefined : loadOlder}
        onEndReachedThreshold={0.4}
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
        renderItem={({ item: section }) => (
          <View style={styles.section}>
            <Text
              variant="label"
              tone="muted"
              accessibilityRole="header"
              style={styles.heading}
            >
              {section.title}
            </Text>
            <Tray>
              {section.rows.map((row) => (
                <VivaRow
                  key={row.id}
                  row={row}
                  onOpen={() => open(row)}
                  onMore={() => setAction({ kind: "menu", row })}
                />
              ))}
            </Tray>
          </View>
        )}
      />

      <Sheet
        ground
        visible={action?.kind === "menu"}
        onClose={() => setAction(null)}
        title={action?.row.title ?? ""}
        description={action?.row.detail}
      >
        <OptionKey
          title="Rename"
          leading={<Icon name="edit" size={22} />}
          onPress={() => {
            if (!action) return;
            setDraft(action.row.title);
            setAction({ kind: "rename", row: action.row });
          }}
        />
        <OptionKey
          title="Delete"
          leading={<Icon name="delete" size={22} color={colors.destructive} />}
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
        <SheetActions onCancel={() => setAction(null)}>
          <Button label="Save" disabled={!draft.trim()} onPress={saveName} />
        </SheetActions>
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
  bar: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md - spacing.xs,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: spacing.sm,
  },
  title: {
    flex: 1,
    fontFamily: fonts.headingRegular,
    fontSize: 22,
    lineHeight: 28,
  },
  search: { paddingHorizontal: spacing.md, paddingBottom: spacing.sm },
  content: {
    flexGrow: 1,
    gap: spacing.lg - spacing.xs,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: spacing.lg,
  },
  section: { gap: spacing.sm },
  heading: { paddingHorizontal: spacing.xs },
  skeletons: { gap: spacing.sm + 4 },
  noMatch: { paddingHorizontal: spacing.xs },
  empty: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.lg,
    paddingBottom: spacing.xl,
  },
  emptyText: { gap: spacing.sm, paddingHorizontal: spacing.md },
  emptyKey: { alignSelf: "stretch" },
  foot: { alignItems: "center", paddingVertical: spacing.sm },
});
