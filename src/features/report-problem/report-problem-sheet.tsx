import { useState } from "react";
import { ScrollView, StyleSheet } from "react-native";

import { Button } from "@/components/ui/button";
import { ChoiceChips } from "@/components/ui/chips";
import { Notice } from "@/components/ui/feedback";
import { TextField } from "@/components/ui/fields";
import { Sheet, SheetActions } from "@/components/ui/sheet";
import { Text } from "@/components/ui/text";
import { httpStatus } from "@/lib/api/errors";
import {
  NOTE_LIMIT,
  reportProblem,
  type ProblemReason,
  type ProblemWhere,
} from "@/lib/api/report-problem";
import { spacing } from "@/theme/tokens";

/**
 * In a student's words: what they noticed, not a moderation category. The
 * one at the top is the most common; the uncomfortable one is plain about
 * what it covers without naming anything frightening.
 */
const REASONS: readonly { value: ProblemReason; label: string }[] = [
  { value: "wrong", label: "It got a fact wrong" },
  { value: "inappropriate", label: "It was rude or unkind" },
  { value: "unsafe", label: "It said something that made me uncomfortable" },
  { value: "other", label: "Something else" },
];

const PLACES: readonly { value: ProblemWhere; label: string }[] = [
  { value: "live", label: "In the conversation" },
  { value: "report", label: "In this report" },
];

type Outcome = "sent" | "already" | "failed" | "missing" | null;

type Props = {
  visible: boolean;
  onClose: () => void;
  sessionId: string;
  /**
   * Where the problem was, when the screen knows: the live screen is the
   * conversation. Left out, the student is asked.
   */
  where?: ProblemWhere;
  /** How far into the viva it is now; only the live screen can say. */
  atSeconds?: () => number;
};

/**
 * "Report a problem" with something Ambrace said (AMBRACE-114). Google Play
 * asks for a way to flag AI content without leaving the app; this is it.
 *
 * A student opens this having just heard something odd, maybe mid-viva, so it
 * asks as little as it can: one tap for what was wrong, one to send. The note
 * is optional. Nothing here suggests the student did something wrong, and it
 * says who reads it. If sending fails, what they chose and wrote stays put.
 */
export function ReportProblemSheet({
  visible,
  onClose,
  sessionId,
  where: knownWhere,
  atSeconds,
}: Props) {
  const [reason, setReason] = useState<ProblemReason | null>(null);
  const [where, setWhere] = useState<ProblemWhere | null>(knownWhere ?? null);
  const [note, setNote] = useState("");
  const [sending, setSending] = useState(false);
  const [outcome, setOutcome] = useState<Outcome>(null);

  const live = knownWhere === "live";
  const done = outcome === "sent" || outcome === "already";
  const ready = reason !== null && where !== null && !sending;

  function close() {
    onClose();
    // Ready for the next report: a finished one is not shown again.
    setReason(null);
    setWhere(knownWhere ?? null);
    setNote("");
    setOutcome(null);
  }

  async function send() {
    if (!reason || !where) return;
    setSending(true);
    setOutcome(null);
    try {
      await reportProblem(sessionId, {
        reason,
        where,
        note,
        ...(atSeconds ? { at_seconds: atSeconds() } : {}),
      });
      setOutcome("sent");
    } catch (error) {
      const status = httpStatus(error);
      setOutcome(
        status === 429 ? "already" : status === 404 ? "missing" : "failed",
      );
    } finally {
      setSending(false);
    }
  }

  if (done) {
    return (
      <Sheet
        visible={visible}
        onClose={close}
        title="Thanks, we'll look into it"
        description={
          outcome === "already"
            ? "We already have your reports for this viva, and we'll read them."
            : "Telling us helps make Ambrace better for everyone."
        }
      >
        {live ? (
          <Text tone="muted">You can carry on with your viva.</Text>
        ) : null}
        <Button label="Done" onPress={close} />
      </Sheet>
    );
  }

  return (
    <Sheet
      visible={visible}
      onClose={close}
      title="Report a problem"
      description={
        "Did Ambrace say something that wasn't right? You haven't done anything wrong. Only the Ambrace team reads this." +
        (live ? " Your viva keeps going while this is open." : "")
      }
    >
      <ScrollView
        contentContainerStyle={styles.form}
        keyboardShouldPersistTaps="handled"
      >
        <ChoiceChips
          legend="What was wrong?"
          options={REASONS}
          value={reason}
          onChange={setReason}
          columns={1}
        />
        {knownWhere ? null : (
          <ChoiceChips
            legend="Where was it?"
            options={PLACES}
            value={where}
            onChange={setWhere}
            columns={2}
          />
        )}
        <TextField
          label="Tell us more"
          optional
          hint="Please don't include your phone number or address."
          value={note}
          onChangeText={setNote}
          maxLength={NOTE_LIMIT}
          multiline
          numberOfLines={3}
        />
        {outcome === "failed" ? (
          <Notice tone="danger">
            We couldn&apos;t send this. Check your connection and try again.
          </Notice>
        ) : outcome === "missing" ? (
          <Notice tone="danger">
            We couldn&apos;t find this viva. It may have been deleted.
          </Notice>
        ) : null}
      </ScrollView>
      <SheetActions onCancel={close}>
        <Button
          label="Send"
          busy={sending}
          busyLabel="Sending…"
          disabled={!ready}
          onPress={() => void send()}
        />
      </SheetActions>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  form: { gap: spacing.md },
});
