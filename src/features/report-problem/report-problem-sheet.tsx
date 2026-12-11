import { useRef, useState } from "react";
import { ScrollView, StyleSheet } from "react-native";

import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/feedback";
import { ChoiceChips } from "@/components/ui/chips";
import { Sheet, SheetActions } from "@/components/ui/sheet";
import { Text } from "@/components/ui/text";
import {
  track,
  type ProblemReason,
  type ProblemWhere,
} from "@/lib/analytics/events";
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

type Props = {
  visible: boolean;
  onClose: () => void;
  sessionId: string;
  /**
   * Where the problem was, when the screen knows: the live screen is the
   * conversation. Left out, the student is asked.
   */
  where?: ProblemWhere;
  /**
   * The viva is still running behind this sheet, so the student can carry on.
   * Only the live screen; a viva that ended early was in the conversation too.
   */
  live?: boolean;
  /**
   * How far into the viva the student was when they opened this; only the
   * live screen can say. Taken on opening, because the viva carries on while
   * the sheet is open.
   */
  atSeconds?: number;
};

/**
 * "Report a problem" with something Ambrace said (AMBRACE-114). Google Play
 * asks for a way to flag AI content without leaving the app; this is it.
 *
 * The report is one PostHog event (`ai_content_reported`), and the team is
 * told of each one from PostHog. There is no note: only fixed choices and
 * the viva's id leave the phone, and the id is enough to read what Ambrace
 * said. PostHog queues the event on the phone, so there is nothing to wait
 * for. The student is thanked unless PostHog could not start or refused the
 * event; then the choice stays, to send again.
 *
 * A student opens this having just heard something odd, maybe mid-viva, so it
 * asks as little as it can: one tap for what was wrong, one to send. Nothing
 * here suggests the student did something wrong, and it says who reads it.
 */
export function ReportProblemSheet({
  visible,
  onClose,
  sessionId,
  where: knownWhere,
  live = false,
  atSeconds,
}: Props) {
  const [reason, setReason] = useState<ProblemReason | null>(null);
  const [where, setWhere] = useState<ProblemWhere | null>(knownWhere ?? null);
  const [sent, setSent] = useState(false);
  const [failed, setFailed] = useState(false);
  // Two quick taps land before the thanks is drawn; only one report goes.
  const sending = useRef(false);

  const ready = reason !== null && where !== null;

  function close() {
    onClose();
    // Ready for the next report: a finished one is not shown again.
    setReason(null);
    setWhere(knownWhere ?? null);
    setSent(false);
    setFailed(false);
    sending.current = false;
  }

  function send() {
    if (!reason || !where || sending.current) return;
    sending.current = true;
    const taken = track("ai_content_reported", {
      viva_session_id: sessionId,
      reason,
      where,
      ...(atSeconds === undefined
        ? {}
        : { at_seconds: Math.max(0, Math.round(atSeconds)) }),
    });
    // Thanks only for a report PostHog took; otherwise the choice stays, to
    // send again.
    sending.current = taken;
    setFailed(!taken);
    setSent(taken);
  }

  if (sent) {
    return (
      <Sheet
        visible={visible}
        onClose={close}
        title="Thanks, we'll look into it"
        description="Telling us helps make Ambrace better for everyone."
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
      <ScrollView contentContainerStyle={styles.form}>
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
        {failed ? (
          <Notice tone="danger">
            We couldn&apos;t send this. Try again in a moment.
          </Notice>
        ) : null}
      </ScrollView>
      <SheetActions onCancel={close}>
        <Button label="Send" disabled={!ready} onPress={send} />
      </SheetActions>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  form: { gap: spacing.md },
});
