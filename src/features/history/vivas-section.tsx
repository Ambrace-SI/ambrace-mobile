import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { Button } from "@/components/ui/button";
import { Skeleton, toast } from "@/components/ui/feedback";
import { FoldSection } from "@/components/ui/fold-section";
import { Text } from "@/components/ui/text";
import { Tray } from "@/components/ui/tray";
import { describeViva, type VivaRow as Row } from "@/lib/history/describe";
import { useHistory } from "@/lib/hooks/use-history";
import { spacing } from "@/theme/tokens";

import { VivaActions } from "./viva-actions";
import { VivaRow } from "./viva-row";

/**
 * Everything the student has done, listed inside the menu under "All", which
 * folds the list away. Finished ones open their report; each can be renamed
 * or deleted from its "more" key.
 */
export function VivasSection({
  onOpenReport,
}: {
  /** A finished viva was pressed: the menu closes and its report opens. */
  onOpenReport: (id: string) => void;
}) {
  const history = useHistory();
  const [picked, setPicked] = useState<Row | null>(null);

  const rows = (history.data ?? []).map((viva) => describeViva(viva));

  const press = (row: Row) => {
    if (row.hasReport) onOpenReport(row.id);
    else if (row.whyNoReport) toast.info(row.whyNoReport);
  };

  return (
    <>
      <FoldSection title="All">
        {history.isPending ? (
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
                  onMore={() => setPicked(row)}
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
      </FoldSection>
      <VivaActions row={picked} onClose={() => setPicked(null)} />
    </>
  );
}

const styles = StyleSheet.create({
  waiting: { gap: spacing.sm },
  failed: { gap: spacing.sm, paddingHorizontal: spacing.xs },
  inset: { paddingHorizontal: spacing.xs },
});
