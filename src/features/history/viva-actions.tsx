import { useState } from "react";

import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/feedback";
import { TextField } from "@/components/ui/fields";
import { Icon } from "@/components/ui/icon";
import { OptionKey } from "@/components/ui/option-key";
import { ConfirmSheet, Sheet, SheetActions } from "@/components/ui/sheet";
import type { VivaRow as Row } from "@/lib/history/describe";
import { useDeleteViva, useRenameViva } from "@/lib/hooks/use-history";
import { useTheme } from "@/theme/theme";

const TITLE_MAX = 200;

type Step = "menu" | "rename" | "delete";

/**
 * What can be done with one past viva: a short menu, then either a sheet to
 * rename it or a question before deleting it. Shown while `row` is set.
 */
export function VivaActions({
  row,
  onClose,
}: {
  /** The viva whose "more" key was pressed, or null when nothing is open. */
  row: Row | null;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const rename = useRenameViva();
  const remove = useDeleteViva();
  const [step, setStep] = useState<Step>("menu");
  const [draft, setDraft] = useState("");

  const close = () => {
    setStep("menu");
    onClose();
  };
  const showing = (wanted: Step) => row !== null && step === wanted;

  const saveName = () => {
    if (!row) return;
    const title = draft.trim();
    close();
    if (!title || title === row.title) return;
    rename.mutate(
      { id: row.id, title },
      { onError: () => toast.error("Couldn't rename that viva. Try again.") },
    );
  };

  const confirmDelete = () => {
    if (!row) return;
    close();
    remove.mutate(row.id, {
      onError: () => toast.error("Couldn't delete that viva. Try again."),
    });
  };

  return (
    <>
      <Sheet
        visible={showing("menu")}
        onClose={close}
        title={row?.title ?? ""}
        description={row?.detail}
      >
        <OptionKey
          title="Rename"
          leading={<Icon name="edit" size={22} />}
          onPress={() => {
            setDraft(row?.title ?? "");
            setStep("rename");
          }}
        />
        <OptionKey
          title="Delete"
          leading={<Icon name="delete" size={22} color={colors.destructive} />}
          onPress={() => setStep("delete")}
        />
      </Sheet>

      <Sheet
        visible={showing("rename")}
        onClose={close}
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
        <SheetActions onCancel={close}>
          <Button label="Save" disabled={!draft.trim()} onPress={saveName} />
        </SheetActions>
      </Sheet>

      <ConfirmSheet
        visible={showing("delete")}
        onClose={close}
        title="Delete this viva?"
        description={`“${row?.title ?? ""}” and its report will be removed for good.`}
        confirmLabel="Delete"
        destructive
        onConfirm={confirmDelete}
      />
    </>
  );
}
