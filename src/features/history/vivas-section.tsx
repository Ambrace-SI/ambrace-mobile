import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { Button } from "@/components/ui/button";
import { Skeleton, toast } from "@/components/ui/feedback";
import { TextField } from "@/components/ui/fields";
import { Icon } from "@/components/ui/icon";
import { OptionKey } from "@/components/ui/option-key";
import { ConfirmSheet, Sheet, SheetActions } from "@/components/ui/sheet";
import { Surface } from "@/components/ui/surface";
import { Text } from "@/components/ui/text";
import { Tray } from "@/components/ui/tray";
import { describeViva, type VivaRow as Row } from "@/lib/history/describe";
import {
  useDeleteViva,
  useHistory,
  useRenameViva,
} from "@/lib/hooks/use-history";
import { useTheme } from "@/theme/theme";
import { radius, spacing } from "@/theme/tokens";

import { VivaRow } from "./viva-row";

const TITLE_MAX = 200;

type Action = { kind: "menu" | "rename" | "delete"; row: Row };

/**
 * The student's past vivas, listed inside the menu under one key that folds
 * them away. Finished ones open their report; each can be renamed or deleted
 * from its "more" key.
 */
export function VivasSection({
  onOpenReport,
}: {
  /** A finished viva was pressed: the menu closes and its report opens. */
  onOpenReport: (id: string) => void;
}) {
  const { colors } = useTheme();
  const history = useHistory();
  const rename = useRenameViva();
  const remove = useDeleteViva();
  const [open, setOpen] = useState(true);
  const [action, setAction] = useState<Action | null>(null);
  const [draft, setDraft] = useState("");

  const rows = (history.data ?? []).map((viva) => describeViva(viva));

  const press = (row: Row) => {
    if (row.hasReport) onOpenReport(row.id);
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

  return (
    <View style={styles.section}>
      <OptionKey
        title="Your vivas"
        subtitle="Past vivas and their reports"
        accessibilityState={{ expanded: open }}
        accessibilityHint={open ? "Hides the list" : "Shows the list"}
        leading={
          <Surface look="sunkenSmall" radius="md" style={styles.well}>
            <Icon name="history" size={21} />
          </Surface>
        }
        trailing={
          <View style={open && styles.turned}>
            <Icon name="expand_more" size={22} color={colors.mutedForeground} />
          </View>
        }
        onPress={() => setOpen(!open)}
      />

      {!open ? null : history.isPending ? (
        <View
          style={styles.waiting}
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel="Loading your vivas"
        >
          <Skeleton />
          <Skeleton />
        </View>
      ) : history.isError ? (
        <View style={styles.failed}>
          <Text variant="small" tone="muted">
            We can&apos;t load your vivas.
          </Text>
          <Button
            compact
            variant="secondary"
            label="Try again"
            busy={history.isFetching}
            busyLabel="Trying…"
            onPress={() => void history.refetch()}
          />
        </View>
      ) : rows.length === 0 ? (
        <Text variant="small" tone="muted" style={styles.inset}>
          Your vivas will appear here, each with its report.
        </Text>
      ) : (
        <>
          <Tray>
            {rows.map((row) => (
              <VivaRow
                key={row.id}
                row={row}
                onOpen={() => press(row)}
                onMore={() => setAction({ kind: "menu", row })}
              />
            ))}
          </Tray>
          {history.hasNextPage ? (
            <Button
              compact
              variant="ghost"
              label={
                history.isFetchNextPageError
                  ? "Couldn't load more. Try again"
                  : "Show older vivas"
              }
              busy={history.isFetchingNextPage}
              busyLabel="Loading"
              onPress={() => void history.fetchNextPage()}
            />
          ) : null}
        </>
      )}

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
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 10 },
  well: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  turned: { transform: [{ rotate: "180deg" }] },
  waiting: { gap: spacing.sm },
  failed: { gap: spacing.sm, paddingHorizontal: spacing.xs },
  inset: { paddingHorizontal: spacing.xs },
});
