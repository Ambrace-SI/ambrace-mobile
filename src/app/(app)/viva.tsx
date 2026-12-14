import { Feather } from "@expo/vector-icons";
import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { useKeepAwake } from "expo-keep-awake";
import { type Href, useRouter } from "expo-router";
import { type ReactNode, useEffect, useRef, useState } from "react";
import {
  BackHandler,
  Linking,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import { AudioManager } from "react-native-audio-api";

import { Button } from "@/components/ui/button";
import { StatePanel } from "@/components/ui/feedback";
import { Screen } from "@/components/ui/screen";
import { ConfirmSheet } from "@/components/ui/sheet";
import { Text } from "@/components/ui/text";
import { LiveCaptions } from "@/components/viva/live-captions";
import { VoiceOrb } from "@/components/viva/voice-orb";
import { ReportProblemSheet } from "@/features/report-problem/report-problem-sheet";
import {
  analyticsOn,
  track,
  type VivaChoiceProperties,
} from "@/lib/analytics/events";
import { trackViva, type VivaTracking } from "@/lib/analytics/viva";
import { abandonViva, startVivaSession } from "@/lib/api/axios";
import { httpStatus } from "@/lib/api/errors";
import { reportPath } from "@/lib/auth/routes";
import { mapVivaRequest } from "@/lib/curriculum/selection";
import { startAssignment } from "@/lib/groups/api";
import { ASSIGNED_KEY } from "@/lib/groups/use-groups";
import { HISTORY_KEY } from "@/lib/hooks/use-history";
import { useMe } from "@/lib/hooks/use-me";
import { useMicrophoneUnheard } from "@/lib/hooks/use-microphone-unheard";
import { useSessionTimer } from "@/lib/hooks/useSessionTimer";
import { useVivaSession } from "@/lib/hooks/useVivaSession";
import { useVivaStore } from "@/lib/store/viva-store";
import {
  launchSelection,
  useVivaLaunch,
  type VivaLaunch,
} from "@/lib/viva/launch";
import {
  liveMoment,
  MOMENT_LABELS,
  type LiveMoment,
} from "@/lib/viva/live-state";
import { describeStartError } from "@/lib/viva/start-error";
import { logVoiceSummary } from "@/lib/viva/voice-summary";
import { useTheme } from "@/theme/theme";
import { spacing } from "@/theme/tokens";
import { DEFAULT_LANGUAGE } from "@/types/profile";
import {
  DEFAULT_VOICE,
  MicrophoneState,
  SessionState,
  type VivaStartResponse,
} from "@/types/viva";

/** A viva the server still believes is running. */
const IN_FLIGHT: ReadonlySet<SessionState> = new Set([
  SessionState.STARTING,
  SessionState.ACTIVE,
  SessionState.CONCLUDING,
]);

function refreshLists(queryClient: QueryClient) {
  void queryClient.invalidateQueries({ queryKey: HISTORY_KEY });
  // A set viva that was just finished is no longer waiting.
  void queryClient.invalidateQueries({ queryKey: ASSIGNED_KEY });
}

/** Tells the server nobody is in the room; the lists refresh either way. */
function releaseViva(queryClient: QueryClient, sessionId: string) {
  void abandonViva(sessionId)
    .catch(() => {})
    .finally(() => refreshLists(queryClient));
}

/**
 * The viva itself, on its own full screen.
 *
 * This screen owns the microphone, the speaker and the connection, so leaving
 * it (by any route) always releases all three. It is almost empty on purpose:
 * the student should be listening and speaking, not reading. Two controls
 * only: mute, and finish.
 */
export default function VivaScreen() {
  useKeepAwake();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data: me } = useMe();
  const session = useVivaSession();
  const { colors } = useTheme();

  // Read here, taken (cleared) once the viva begins, so reopening this screen
  // can never start a second one.
  const [launch] = useState(() => useVivaLaunch.getState().launch);
  // "creating": asking the server for a viva. "live": the engine has it.
  const [phase, setPhase] = useState<"creating" | "live">("creating");
  const [startError, setStartError] = useState<string | null>(null);
  const [ending, setEnding] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  // Set while the microphone still has to be allowed; nothing starts before.
  const [micAsk, setMicAsk] = useState<"explain" | "blocked" | null>(null);
  const waiting = useRef<(() => void) | null>(null);
  // "Report a problem" with what Ambrace said (AMBRACE-114). While it is open
  // the viva goes on, and the screen does not move away under the student.
  const [reporting, setReporting] = useState(false);
  // How far in the viva was when the flag was tapped: it carries on while
  // the student chooses.
  const [reportAt, setReportAt] = useState(0);
  const liveSince = useRef<number | null>(null);

  const here = useRef(true);
  const begun = useRef(false);
  const tracking = useRef<VivaTracking | null>(null);

  const moment: LiveMoment = startError
    ? "error"
    : phase === "creating"
      ? "connecting"
      : liveMoment(session);
  const ended = moment === "completed" || moment === "error";
  const over = ended || moment === "leaving";
  const canSpeak = !over && moment !== "concluding";
  const connecting = moment === "connecting";
  const unheard = useMicrophoneUnheard(moment === "listening");

  const { sessionId, requestConclusion, error } = session;
  const studentName = me?.profile?.name;

  useEffect(() => {
    if (begun.current) return;
    begun.current = true;
    const taken = useVivaLaunch.getState().takeLaunch();
    if (!taken || !studentName) {
      router.back();
      return;
    }
    const start = () => void begin(taken, studentName);
    // A viva is created only once the microphone is allowed. The first time,
    // one screen says why before Android asks.
    AudioManager.checkRecordingPermissions()
      .then((status) => {
        if (!here.current) return;
        if (status === "Granted") return start();
        waiting.current = start;
        setMicAsk("explain");
      })
      // If the phone cannot say, the engine asks and reports any refusal.
      .catch(start);
    // Runs once: the launch is consumed and cannot be replayed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function allowMicrophone() {
    const status = await AudioManager.requestRecordingPermissions().catch(
      () => "Denied" as const,
    );
    if (!here.current) return;
    if (status !== "Granted") {
      setMicAsk("blocked");
      return;
    }
    setMicAsk(null);
    waiting.current?.();
  }

  async function begin(taken: VivaLaunch, name: string) {
    const selection = launchSelection(taken);
    const language = me?.profile?.preferred_language ?? DEFAULT_LANGUAGE;
    const chapter = selection.chapters[0];
    const choice: VivaChoiceProperties = {
      class_level: selection.class_level,
      subject_id: selection.subject_id,
      subject: selection.subject_name,
      chapter_id: chapter.id,
      chapter: chapter.name,
      topic_count: chapter.topics.length,
      voice: DEFAULT_VOICE,
      language,
    };
    track("viva_requested", choice);

    // First the viva is created. If that fails, there never was one.
    let response: VivaStartResponse;
    try {
      // Nothing from an earlier viva may leak into this one.
      session.resetSession();
      response =
        taken.kind === "practice"
          ? await startVivaSession(
              mapVivaRequest(name, DEFAULT_VOICE, selection, language),
            )
          : await startAssignment(
              taken.assignment.group_id,
              taken.assignment.assignment_id,
              language,
            );
    } catch (failure) {
      track("viva_start_failed", {
        ...choice,
        status: httpStatus(failure) ?? null,
      });
      if (here.current) setStartError(describeStartError(failure));
      return;
    }
    if (!here.current) {
      // The student left while the viva was being created.
      releaseViva(queryClient, response.viva_session_id);
      return;
    }

    // Then the room opens. From here a failure is the viva's own, and the
    // engine reports it through the session state.
    tracking.current = trackViva(response.viva_session_id, choice);
    session.setSessionData(response);
    // Asks for the microphone, then connects.
    const running = session.initializeSession();
    liveSince.current = Date.now();
    setPhase("live");
    await running.catch(() => {});
  }

  // A finished viva goes straight to its report. `replace`: Back from the
  // report should not land on a finished call.
  // A report being written finishes first.
  useEffect(() => {
    if (moment !== "completed" || reporting) return;
    refreshLists(queryClient);
    if (sessionId) router.replace(reportPath(sessionId) as Href);
  }, [moment, queryClient, router, sessionId, reporting]);

  // The engine gave the viva up (cancelled, or it could not go on): home,
  // taking the reason along.
  useEffect(() => {
    if (moment !== "leaving" || reporting) return;
    if (error) useVivaLaunch.getState().setLastError(error);
    router.back();
  }, [moment, error, router, reporting]);

  useEffect(() => {
    if (over) logVoiceSummary("viva over");
  }, [over]);
  useEffect(() => {
    if (!unheard) return;
    logVoiceSummary("microphone unheard");
    tracking.current?.microphoneUnheard();
  }, [unheard]);

  // Leaving ends the visit, however the student leaves.
  useEffect(
    () => () => {
      here.current = false;
      const state = useVivaStore.getState();
      if (
        state.sessionId &&
        !state.conclusionData &&
        IN_FLIGHT.has(state.sessionState)
      )
        releaseViva(queryClient, state.sessionId);
      else refreshLists(queryClient);
      tracking.current?.leave();
      tracking.current = null;
      state.resetSession();
    },
    [queryClient],
  );

  // Android Back never drops a viva silently: it asks first while the
  // conversation is on, and is ignored while an ending is being prepared.
  useEffect(() => {
    const subscription = BackHandler.addEventListener(
      "hardwareBackPress",
      () => {
        if (ended) return false;
        if (moment === "connecting") void end();
        else if (canSpeak) setConfirmEnd(true);
        return true;
      },
    );
    return () => subscription.remove();
    // `end` only reads refs and stable callbacks.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ended, moment, canSpeak]);

  async function end() {
    if (phase === "creating") {
      // Nothing to conclude yet; `begin` releases the viva if one arrives.
      router.back();
      return;
    }
    setEnding(true);
    try {
      await requestConclusion();
    } finally {
      if (here.current) setEnding(false);
    }
  }

  const reportSheet =
    sessionId && phase === "live" && analyticsOn() ? (
      <ReportProblemSheet
        visible={reporting}
        onClose={() => setReporting(false)}
        sessionId={sessionId}
        where="live"
        live
        atSeconds={reportAt}
      />
    ) : null;

  // The sheet sits beside the screen, in the same place whether the viva is
  // on or has just ended, so a report being written survives the change.
  const withReportSheet = (screen: ReactNode) => (
    <>
      {screen}
      {reportSheet}
    </>
  );

  const selection = launch ? launchSelection(launch) : null;
  const scope = selection
    ? `${selection.subject_name} · ${selection.chapters[0].name}`
    : "";

  if (micAsk) {
    const blocked = micAsk === "blocked";
    return (
      <Screen
        scroll={false}
        footer={
          <>
            <Button
              label={blocked ? "Open settings" : "Continue"}
              onPress={() =>
                blocked ? void Linking.openSettings() : void allowMicrophone()
              }
            />
            <Button
              variant="ghost"
              label={blocked ? "Go back" : "Not now"}
              onPress={() => router.back()}
            />
          </>
        }
      >
        <View style={styles.ask}>
          <View style={[styles.askIcon, { backgroundColor: colors.muted }]}>
            <Feather
              name={blocked ? "mic-off" : "mic"}
              size={32}
              color={colors.foreground}
            />
          </View>
          <Text variant="title" center accessibilityRole="header">
            {blocked
              ? "The microphone is turned off"
              : "Ambrace needs to hear you"}
          </Text>
          <Text tone="muted" center style={styles.note}>
            {blocked
              ? "Allow the microphone for Ambrace in your phone's settings, then start your viva again."
              : "A viva is a spoken conversation. Ambrace uses your microphone only while a viva is on. Your phone will ask you to allow it next."}
          </Text>
        </View>
      </Screen>
    );
  }

  if (ended) {
    return withReportSheet(
      <Screen scroll={false}>
        {moment === "completed" ? (
          <StatePanel
            label="Well done"
            title="Opening your report…"
            action={
              sessionId
                ? {
                    label: "Open my report",
                    onPress: () =>
                      router.replace(reportPath(sessionId) as Href),
                  }
                : undefined
            }
            secondaryAction={{
              label: "Back to home",
              onPress: () => router.back(),
            }}
          />
        ) : (
          <StatePanel
            label={startError ? "Viva not started" : "Viva stopped"}
            title={
              startError
                ? "We couldn't start your viva."
                : "This viva couldn't continue."
            }
            body={
              startError ??
              `${error ?? "Something went wrong on the line."} Nothing has been marked against you.`
            }
            action={{ label: "Back to home", onPress: () => router.back() }}
          />
        )}
      </Screen>,
    );
  }

  return withReportSheet(
    <Screen
      scroll={false}
      footer={
        moment === "concluding" ? (
          // The end is what a student remembers: no controls, only kind words.
          <View style={styles.closing} accessibilityLiveRegion="polite">
            <Text variant="subtitle" center>
              Well done.
            </Text>
            <Text variant="small" tone="muted" center>
              Ambrace is wrapping up. Your report opens next.
            </Text>
          </View>
        ) : (
          <View style={styles.controls}>
            <View style={styles.side} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                session.isMuted ? "Unmute microphone" : "Mute microphone"
              }
              accessibilityState={{
                selected: session.isMuted,
                disabled: !canSpeak || connecting,
              }}
              disabled={!canSpeak || connecting}
              android_ripple={{ color: colors.pill, borderless: true }}
              onPress={session.toggleMute}
              style={[
                styles.mute,
                {
                  borderColor: session.isMuted ? colors.ember : "transparent",
                  backgroundColor: colors.muted,
                  opacity: !canSpeak || connecting ? 0.45 : 1,
                },
              ]}
            >
              <Feather
                name={session.isMuted ? "mic-off" : "mic"}
                size={28}
                color={session.isMuted ? colors.emberText : colors.foreground}
              />
            </Pressable>
            <View style={styles.side}>
              <Button
                compact
                variant="ghost"
                label={connecting ? "Cancel" : "Finish"}
                busy={ending}
                busyLabel="One moment"
                disabled={!canSpeak}
                onPress={() => (connecting ? void end() : setConfirmEnd(true))}
              />
            </View>
          </View>
        )
      }
    >
      <View style={styles.header}>
        <View style={styles.headerRow}>
          <Text
            variant="small"
            tone="muted"
            numberOfLines={1}
            style={styles.scope}
          >
            {scope}
          </Text>
          {reportSheet ? (
            // Top corner, away from the thumb and the two live controls.
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Report a problem with what Ambrace said"
              hitSlop={4}
              android_ripple={{ color: colors.pill, borderless: true }}
              onPress={() => {
                setReportAt(
                  liveSince.current
                    ? (Date.now() - liveSince.current) / 1000
                    : 0,
                );
                setReporting(true);
              }}
              style={styles.flag}
            >
              <Feather name="flag" size={20} color={colors.mutedForeground} />
            </Pressable>
          ) : null}
        </View>
        {phase === "live" ? (
          <SessionClock onTimeLimit={requestConclusion} />
        ) : null}
      </View>

      <View style={styles.stage}>
        <VoiceOrb moment={moment} size={200} />
        <Text variant="label" tone="muted" accessibilityLiveRegion="polite">
          {MOMENT_LABELS[moment]}
        </Text>
        {unheard ? (
          <Text
            variant="small"
            tone="muted"
            center
            accessibilityLiveRegion="polite"
            style={styles.note}
          >
            I can&apos;t hear anything. If you&apos;re speaking, check that your
            microphone isn&apos;t covered or in use by another app.
          </Text>
        ) : null}
        {session.connectionNotice ? (
          <Text
            variant="small"
            tone="muted"
            center
            accessibilityLiveRegion="polite"
          >
            {session.connectionNotice}
          </Text>
        ) : null}
        {error ? (
          <Text variant="small" tone="danger" center accessibilityRole="alert">
            {error}
          </Text>
        ) : null}
      </View>

      {connecting ? (
        <View style={styles.checks}>
          <ReadyCheck done={phase === "live"} label="Setting up your viva" />
          <ReadyCheck
            done={session.microphoneState === MicrophoneState.ACTIVE}
            label="Turning on your microphone"
          />
          <ReadyCheck done={false} label="Ambrace is getting ready" />
        </View>
      ) : (
        <View style={styles.captions}>
          <LiveCaptions transcripts={session.transcripts} />
        </View>
      )}

      <ConfirmSheet
        visible={confirmEnd && canSpeak}
        onClose={() => setConfirmEnd(false)}
        title="Finish this viva?"
        description="Ambrace will wrap up, and your report will cover what you have talked through so far."
        confirmLabel="Finish and get my report"
        cancelLabel="Keep going"
        onConfirm={() => {
          setConfirmEnd(false);
          void end();
        }}
      />
    </Screen>,
  );
}

/** One step of getting the room ready, so the wait says what it is waiting for. */
function ReadyCheck({ done, label }: { done: boolean; label: string }) {
  const { colors } = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={`${label}: ${done ? "done" : "in progress"}`}
      style={styles.check}
    >
      <Feather
        name={done ? "check-circle" : "circle"}
        size={18}
        color={done ? colors.foreground : colors.mutedForeground}
      />
      <Text variant="small" tone={done ? "default" : "muted"}>
        {label}
      </Text>
    </View>
  );
}

/**
 * Time left as a thin line that shortens: a large countdown turns a
 * conversation into a race. The number appears, with words, only for the last
 * two minutes, so colour is never the only signal. At zero Ambrace is
 * asked to wrap up.
 */
function SessionClock({ onTimeLimit }: { onTimeLimit: () => void }) {
  const { formattedTime, progress, isWarning, isUrgent } =
    useSessionTimer(onTimeLimit);
  const { colors } = useTheme();
  const color = isUrgent
    ? colors.destructive
    : isWarning
      ? colors.warning
      : colors.mutedForeground;
  return (
    <View
      accessible
      accessibilityRole="timer"
      accessibilityLabel={`Time left ${formattedTime}`}
      style={styles.clock}
    >
      {isWarning ? (
        <Text variant="label" style={[styles.clockWords, { color }]}>
          {isUrgent ? "Ending soon" : "Almost time"} {formattedTime}
        </Text>
      ) : null}
      <View style={[styles.track, { backgroundColor: colors.muted }]}>
        <View
          style={[
            styles.left,
            {
              backgroundColor: color,
              width: `${Math.max(0, Math.min(100, progress))}%`,
            },
          ]}
        />
      </View>
    </View>
  );
}

const MUTE_SIZE = 76;

const styles = StyleSheet.create({
  header: { gap: spacing.sm },
  headerRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  scope: { flex: 1 },
  flag: {
    width: 44,
    height: 44,
    marginVertical: -spacing.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  clock: { gap: spacing.xs },
  clockWords: { fontVariant: ["tabular-nums"] },
  track: { height: 3, borderRadius: 2, overflow: "hidden" },
  left: { height: 3, borderRadius: 2 },
  stage: { alignItems: "center", gap: spacing.md, paddingTop: spacing.xl },
  note: { maxWidth: 320 },
  ask: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.md,
  },
  askIcon: {
    width: 88,
    height: 88,
    borderRadius: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  checks: {
    flex: 1,
    alignSelf: "center",
    justifyContent: "center",
    gap: spacing.sm + 4,
  },
  check: { flexDirection: "row", alignItems: "center", gap: spacing.sm + 4 },
  captions: { flex: 1, justifyContent: "flex-end", paddingTop: spacing.lg },
  closing: { gap: spacing.xs, paddingVertical: spacing.md },
  controls: { flexDirection: "row", alignItems: "center" },
  side: { flex: 1, alignItems: "flex-end" },
  mute: {
    width: MUTE_SIZE,
    height: MUTE_SIZE,
    borderRadius: MUTE_SIZE / 2,
    borderWidth: 2,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
});
