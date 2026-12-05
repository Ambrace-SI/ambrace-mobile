import { Feather } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { type ReactNode, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";

import { Button } from "@/components/ui/button";
import { Skeleton, StatePanel } from "@/components/ui/feedback";
import { BackLink, Screen } from "@/components/ui/screen";
import { Text } from "@/components/ui/text";
import {
  analyticsOn,
  track,
  type FeedbackRating,
  type FeedbackSubject,
} from "@/lib/analytics/events";
import { httpStatus } from "@/lib/api/errors";
import { useVivaFeedback } from "@/lib/hooks/use-viva-result";
import { useTheme } from "@/theme/theme";
import { radius, spacing } from "@/theme/tokens";
import {
  STAGE_LABELS,
  STAGES,
  type VivaFeedback,
  type VivaSession,
} from "@/types/viva";

const DATE = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

/**
 * One viva's report: what went well, what is not secure yet, and what to
 * practise next. There is no score; the feedback is written from the
 * conversation and may still be being prepared when this opens.
 */
export default function ReportScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { colors } = useTheme();
  const {
    data: session,
    isPending,
    error,
    refetch,
    isFetching,
    preparation,
    retry,
  } = useVivaFeedback(id, (attempts) =>
    track("feedback_failed", { viva_session_id: id, attempts }),
  );

  // Once per report opened, when there is something to count.
  const feedback = session?.feedback ?? null;
  useEffect(() => {
    if (!session) return;
    const viva_session_id = session.viva_session_id;
    if (session.status !== "completed") {
      track("report_empty", { viva_session_id });
      return;
    }
    if (!feedback) return;
    track("report_viewed", {
      viva_session_id,
      class_level: session.class_level,
      evidence_status: feedback.evidence_status,
      ...feedback.progress,
      strengths: feedback.strengths.length,
      areas_to_work_on: feedback.areas_to_work_on.length,
    });
  }, [session, feedback]);

  const home = () => router.dismissTo("/");

  if (isPending) {
    return (
      <Frame>
        <View
          accessibilityRole="progressbar"
          accessibilityLabel="Loading your report"
        >
          <Skeleton style={{ height: 96 }} />
        </View>
        <Skeleton style={{ height: 120 }} />
        <Skeleton style={{ height: 200 }} />
      </Frame>
    );
  }

  if (error) {
    // 422 is an address that could never be a viva; retrying cannot help.
    const missing = [404, 403, 422].includes(httpStatus(error) ?? 0);
    return (
      <Frame fill>
        {missing ? (
          <StatePanel
            title="We can't find that report"
            body="It may have been removed, or it belongs to a different account."
          />
        ) : (
          <StatePanel
            title="We couldn't load this report"
            body="Check your connection and try again."
            action={{
              label: "Try again",
              busy: isFetching,
              busyLabel: "Trying…",
              onPress: () => void refetch(),
            }}
          />
        )}
      </Frame>
    );
  }

  if (!session.feedback) {
    if (preparation === "preparing") {
      return (
        <Frame>
          <View style={styles.preparing} accessibilityLiveRegion="polite">
            <View style={styles.preparingLabel}>
              <ActivityIndicator size="small" color={colors.foreground} />
              <Text variant="label" tone="muted">
                Preparing your feedback
              </Text>
            </View>
            <Text variant="title">Reading back through your viva</Text>
            <Text tone="muted">
              This usually takes 10 to 20 seconds. You can stay on this page.
            </Text>
          </View>
          <Skeleton style={{ height: 120 }} />
          <Skeleton style={{ height: 160 }} />
        </Frame>
      );
    }
    return (
      <Frame fill>
        {preparation === "failed" ? (
          <StatePanel
            title="We couldn't prepare your feedback yet"
            body="Your viva is saved, so nothing is lost. Try again in a moment."
            action={{ label: "Try again", onPress: retry }}
          />
        ) : (
          <StatePanel
            title="There's no report for this viva"
            body="It ended before the conversation could be saved. Start another whenever you're ready."
            action={{ label: "Start another viva", onPress: home }}
          />
        )}
      </Frame>
    );
  }

  return (
    <Screen
      footer={
        <Button variant="ember" label="Start another viva" onPress={home} />
      }
    >
      <BackLink label="Home" onPress={home} />
      <ReportBody session={session} feedback={session.feedback} />
      {analyticsOn() ? (
        <FeedbackPrompt
          sessionId={session.viva_session_id}
          evidence={session.feedback.evidence_status}
        />
      ) : null}
    </Screen>
  );
}

function Frame({ children, fill }: { children: ReactNode; fill?: boolean }) {
  const router = useRouter();
  return (
    <Screen scroll={!fill}>
      <BackLink label="Home" onPress={() => router.dismissTo("/")} />
      {children}
    </Screen>
  );
}

function ReportBody({
  session,
  feedback,
}: {
  session: VivaSession;
  feedback: VivaFeedback;
}) {
  const { colors } = useTheme();
  const assessed = feedback.evidence_status === "assessed";
  const staged = feedback.concepts.filter((concept) => concept.stage !== null);
  const untested = feedback.concepts.filter(
    (concept) => concept.stage === null,
  );
  const started = new Date(session.started_at);
  const when = Number.isNaN(started.getTime()) ? null : DATE.format(started);

  return (
    <View style={styles.body}>
      <View style={styles.head}>
        <Text variant="label" tone="muted">
          {[`Class ${session.class_level}`, when].filter(Boolean).join(" · ")}
        </Text>
        <Text variant="display" accessibilityRole="header">
          {session.topic}
        </Text>
      </View>

      <Text style={styles.overview}>{feedback.overview}</Text>

      <View
        style={[
          styles.goal,
          { backgroundColor: colors.card, borderColor: colors.border },
        ]}
      >
        <View style={[styles.goalBar, { backgroundColor: colors.ember }]} />
        <View style={styles.goalText}>
          <Text variant="label" tone="muted">
            Your next goal
          </Text>
          <Text variant="heading">{feedback.next_goal}</Text>
        </View>
      </View>

      {assessed ? (
        <>
          <Section title="What went well">
            {feedback.strengths.length === 0 ? (
              <Text tone="muted">Nothing was singled out this time.</Text>
            ) : (
              feedback.strengths.map((item, index) => (
                <Point key={index} icon="check" color={colors.success}>
                  <Text style={styles.pointText}>{item.point}</Text>
                </Point>
              ))
            )}
          </Section>
          <Section title="Not secure yet">
            {feedback.areas_to_work_on.length === 0 ? (
              <Text tone="muted">Nothing stood out as a gap this time.</Text>
            ) : (
              feedback.areas_to_work_on.map((item, index) => (
                <Point key={index} icon="arrow-right" color={colors.emberText}>
                  <Text style={styles.pointText}>{item.point}</Text>
                  {item.misconception ? (
                    <Text variant="small" tone="muted">
                      The idea to rethink: {item.misconception}
                    </Text>
                  ) : null}
                </Point>
              ))
            )}
          </Section>
        </>
      ) : null}

      {feedback.next_steps.length > 0 ? (
        <Section title="Practise next">
          {feedback.next_steps.map((step, index) => (
            <View key={index} style={styles.point}>
              <Text variant="heading" tone="muted" style={styles.number}>
                {index + 1}
              </Text>
              <View style={styles.pointBody}>
                <Text style={styles.pointText}>{step.action}</Text>
                <Text variant="small" tone="muted">
                  Check yourself: {step.how_to_check}
                </Text>
              </View>
            </View>
          ))}
        </Section>
      ) : null}

      {assessed && staged.length > 0 ? (
        <Section
          title="Where you are on each idea"
          subtitle="From this one conversation: Starting out → Building → Got it → Going further. Every idea can move along."
        >
          {staged.map((concept, index) => {
            const reached = STAGES.indexOf(concept.stage!);
            return (
              <View
                key={index}
                style={[styles.concept, { borderColor: colors.border }]}
                accessible
                accessibilityLabel={`${concept.concept}: ${STAGE_LABELS[concept.stage!]}`}
              >
                <Text style={styles.conceptName}>{concept.concept}</Text>
                <View style={styles.stage}>
                  <View style={styles.dots}>
                    {STAGES.map((stage, at) => (
                      <View
                        key={stage}
                        style={[
                          styles.dot,
                          {
                            borderColor: colors.foreground,
                            backgroundColor:
                              at <= reached ? colors.foreground : "transparent",
                          },
                        ]}
                      />
                    ))}
                  </View>
                  <Text variant="small" tone="muted">
                    {STAGE_LABELS[concept.stage!]}
                  </Text>
                </View>
              </View>
            );
          })}
          {untested.length > 0 ? (
            <Text variant="small" tone="muted">
              Not really tested this time:{" "}
              {untested.map((concept) => concept.concept).join(", ")}
            </Text>
          ) : null}
        </Section>
      ) : null}

      {feedback.coverage_note ? (
        <Section title="What this viva could not show">
          <Text tone="muted">{feedback.coverage_note}</Text>
        </Section>
      ) : null}
    </View>
  );
}

function Section({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  return (
    <View style={styles.section}>
      <Text variant="heading" accessibilityRole="header">
        {title}
      </Text>
      {subtitle ? (
        <Text variant="small" tone="muted">
          {subtitle}
        </Text>
      ) : null}
      {children}
    </View>
  );
}

function Point({
  icon,
  color,
  children,
}: {
  icon: "check" | "arrow-right";
  color: string;
  children: ReactNode;
}) {
  return (
    <View style={styles.point}>
      <Feather name={icon} size={18} color={color} style={styles.pointIcon} />
      <View style={styles.pointBody}>{children}</View>
    </View>
  );
}

const QUESTIONS: Record<FeedbackSubject, string> = {
  session: "How was the session?",
  report: "How is the report?",
};
const RATINGS: { value: FeedbackRating; label: string }[] = [
  { value: "bad", label: "Bad" },
  { value: "fine", label: "Fine" },
  { value: "good", label: "Good" },
];

/** Two quick questions at the end of a report. Shown only when analytics is on. */
function FeedbackPrompt({
  sessionId,
  evidence,
}: {
  sessionId: string;
  evidence: VivaFeedback["evidence_status"];
}) {
  const { colors } = useTheme();
  const [at, setAt] = useState<FeedbackSubject | "thanks" | "closed">(
    "session",
  );
  if (at === "closed") return null;

  return (
    <View
      style={[
        styles.prompt,
        { backgroundColor: colors.card, borderColor: colors.border },
      ]}
    >
      {at === "thanks" ? (
        <Text tone="muted" accessibilityLiveRegion="polite">
          Thank you. That helps us make Ambrace better.
        </Text>
      ) : (
        <>
          <View style={styles.promptHead}>
            <Text variant="heading">{QUESTIONS[at]}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close these questions"
              hitSlop={12}
              onPress={() => {
                track("viva_feedback_dismissed", {
                  viva_session_id: sessionId,
                  at,
                });
                setAt("closed");
              }}
            >
              <Feather name="x" size={18} color={colors.mutedForeground} />
            </Pressable>
          </View>
          <View style={styles.ratings}>
            {RATINGS.map((rating) => (
              <Button
                key={rating.value}
                compact
                variant="secondary"
                label={rating.label}
                style={styles.rating}
                onPress={() => {
                  track("viva_feedback_given", {
                    viva_session_id: sessionId,
                    about: at,
                    rating: rating.value,
                    evidence_status: evidence,
                  });
                  setAt(at === "session" ? "report" : "thanks");
                }}
              />
            ))}
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.lg },
  head: { gap: spacing.xs },
  overview: { fontSize: 17, lineHeight: 26 },
  preparing: { gap: spacing.sm, marginTop: spacing.md },
  preparingLabel: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  goal: {
    flexDirection: "row",
    borderWidth: 1,
    borderRadius: radius.lg,
    overflow: "hidden",
  },
  goalBar: { width: 4 },
  goalText: { flex: 1, gap: spacing.xs, padding: spacing.md },
  section: { gap: spacing.sm + 4 },
  point: { flexDirection: "row", gap: spacing.sm + 4 },
  pointIcon: { marginTop: 3 },
  pointBody: { flex: 1, gap: 2 },
  pointText: { lineHeight: 24 },
  number: { width: 20 },
  concept: {
    gap: spacing.xs + 2,
    paddingBottom: spacing.sm + 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  conceptName: { lineHeight: 22 },
  stage: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  dots: { flexDirection: "row", gap: 5 },
  dot: { width: 10, height: 10, borderRadius: 5, borderWidth: 1.5 },
  prompt: {
    gap: spacing.sm + 4,
    padding: spacing.md,
    borderWidth: 1,
    borderRadius: radius.lg,
    marginTop: spacing.md,
  },
  promptHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
  },
  ratings: { flexDirection: "row", gap: spacing.sm },
  rating: { flex: 1 },
});
