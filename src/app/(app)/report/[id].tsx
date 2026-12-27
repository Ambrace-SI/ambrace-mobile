import { useLocalSearchParams, useRouter } from "expo-router";
import { type ReactNode, useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";

import { MarkLoader } from "@/components/brand/mark-loader";
import { Button } from "@/components/ui/button";
import { Skeleton, StatePanel } from "@/components/ui/feedback";
import { Icon, type IconName } from "@/components/ui/icon";
import { IconKey } from "@/components/ui/icon-key";
import { Screen, TopBar } from "@/components/ui/screen";
import { Surface } from "@/components/ui/surface";
import { Text } from "@/components/ui/text";
import { Tray } from "@/components/ui/tray";
import { ReportProblemSheet } from "@/features/report-problem/report-problem-sheet";
import {
  analyticsOn,
  track,
  type FeedbackRating,
  type FeedbackSubject,
} from "@/lib/analytics/events";
import { httpStatus } from "@/lib/api/errors";
import { useVivaFeedback } from "@/lib/hooks/use-viva-result";
import { useTheme } from "@/theme/theme";
import { fonts, radius, spacing } from "@/theme/tokens";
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
  // "Report a problem" with something Ambrace said (AMBRACE-114).
  const [reporting, setReporting] = useState(false);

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
              <MarkLoader label="Rewinding your viva" size={28} />
              <Text variant="label" tone="muted">
                Rewinding your viva
              </Text>
            </View>
            <Text variant="title">
              Finding what clicked and what&apos;s next
            </Text>
            <Text tone="muted">
              Your feedback is being written. It can take about a minute. Head
              out if you want, your report will be in Your vivas.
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
          <>
            <StatePanel
              title="There's no report for this viva"
              body="It ended before the conversation could be saved. Start another whenever you're ready."
              action={{ label: "Start another viva", onPress: home }}
              // A viva left because of what Ambrace said ends here too.
              // Reports travel with analytics, so without it there is none.
              secondaryAction={
                analyticsOn()
                  ? {
                      label: "Report a problem with this viva",
                      onPress: () => setReporting(true),
                    }
                  : undefined
              }
            />
            <ReportProblemSheet
              visible={reporting}
              onClose={() => setReporting(false)}
              sessionId={session.viva_session_id}
              where="live"
            />
          </>
        )}
      </Frame>
    );
  }

  return (
    <Screen
      ground
      bar={<TopBar title="Report" />}
      footer={<Button label="Start another viva" onPress={home} />}
    >
      <ReportBody session={session} feedback={session.feedback} />
      {analyticsOn() ? (
        <>
          <FeedbackPrompt
            sessionId={session.viva_session_id}
            evidence={session.feedback.evidence_status}
          />
          <Button
            variant="ghost"
            compact
            label="Report a problem"
            icon={<Icon name="flag" size={20} />}
            accessibilityHint="Tell the Ambrace team about something wrong in this viva or report"
            onPress={() => setReporting(true)}
            style={styles.reportProblem}
          />
          <ReportProblemSheet
            visible={reporting}
            onClose={() => setReporting(false)}
            sessionId={session.viva_session_id}
          />
        </>
      ) : null}
    </Screen>
  );
}

function Frame({ children, fill }: { children: ReactNode; fill?: boolean }) {
  return (
    <Screen ground scroll={!fill} bar={<TopBar title="Report" />}>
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
        <Text accessibilityRole="header" style={styles.topic}>
          {session.topic}
        </Text>
      </View>

      {assessed && staged.length > 0 ? (
        <Section
          title="Where you are on each idea"
          subtitle="From this one conversation: Starting out → Building → Got it → Going further. Every idea can move along."
        >
          <Tray>
            {staged.map((concept, index) => {
              const reached = STAGES.indexOf(concept.stage!);
              return (
                <View
                  key={index}
                  style={styles.concept}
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
                              backgroundColor:
                                at <= reached
                                  ? colors.foreground
                                  : colors.hairline,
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
          </Tray>
          {untested.length > 0 ? (
            <Text variant="small" tone="muted">
              Not really tested this time:{" "}
              {untested.map((concept) => concept.concept).join(", ")}
            </Text>
          ) : null}
        </Section>
      ) : null}

      <Surface look="raisedSmall" radius="lg" style={styles.goal}>
        <View style={styles.goalLabel}>
          <View style={[styles.goalPoint, { backgroundColor: colors.ember }]} />
          <Text variant="label" tone="muted">
            Your next goal
          </Text>
        </View>
        <Text variant="heading">{feedback.next_goal}</Text>
      </Surface>

      <Text style={styles.overview}>{feedback.overview}</Text>

      {assessed ? (
        <>
          <Section title="What went well">
            {feedback.strengths.length === 0 ? (
              <Text tone="muted">Nothing was singled out this time.</Text>
            ) : (
              feedback.strengths.map((item, index) => (
                <Point
                  key={index}
                  icon="check_circle_filled"
                  color={colors.success}
                >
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
                <Point key={index} icon="adjust" color={colors.emberText}>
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
  icon: IconName;
  color: string;
  children: ReactNode;
}) {
  return (
    <View style={styles.point}>
      <View style={styles.pointIcon}>
        <Icon name={icon} size={20} color={color} />
      </View>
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
  const [at, setAt] = useState<FeedbackSubject | "thanks" | "closed">(
    "session",
  );
  if (at === "closed") return null;

  return (
    <Surface look="sunkenSmall" radius="lg" style={styles.prompt}>
      {at === "thanks" ? (
        <Text tone="muted" accessibilityLiveRegion="polite">
          Thank you. That helps us make Ambrace better.
        </Text>
      ) : (
        <>
          <View style={styles.promptHead}>
            <Text variant="heading" style={styles.question}>
              {QUESTIONS[at]}
            </Text>
            <IconKey
              icon="close"
              size={48}
              look="flat"
              accessibilityLabel="Close these questions"
              onPress={() => {
                track("viva_feedback_dismissed", {
                  viva_session_id: sessionId,
                  at,
                });
                setAt("closed");
              }}
            />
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
    </Surface>
  );
}

const styles = StyleSheet.create({
  reportProblem: { alignSelf: "center" },
  body: { gap: spacing.lg },
  head: { gap: spacing.xs },
  overview: { fontSize: 17, lineHeight: 26 },
  preparing: { gap: spacing.sm, marginTop: spacing.md },
  preparingLabel: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  topic: { fontFamily: fonts.headingLight, fontSize: 30, lineHeight: 38 },
  goal: { gap: spacing.sm, padding: spacing.md },
  goalLabel: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  goalPoint: { width: 10, height: 10, borderRadius: radius.pill },
  question: { flex: 1 },
  section: { gap: spacing.sm + 4 },
  point: { flexDirection: "row", gap: spacing.sm + 4 },
  pointIcon: { marginTop: 2 },
  pointBody: { flex: 1, gap: 2 },
  pointText: { lineHeight: 24 },
  number: { width: 20 },
  concept: {
    gap: spacing.xs + 2,
    paddingVertical: spacing.sm + 4,
    paddingHorizontal: spacing.md - spacing.xs,
  },
  conceptName: { lineHeight: 22 },
  stage: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  dots: { flexDirection: "row", gap: 4 },
  dot: { width: 22, height: 6, borderRadius: 3 },
  prompt: {
    gap: spacing.sm + 4,
    padding: spacing.md,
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
