import { Feather } from "@expo/vector-icons";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { fetchUserAttributes } from "aws-amplify/auth";
import { useEffect, useRef, useState } from "react";
import { BackHandler, Pressable, StyleSheet, View } from "react-native";

import { PhoneField } from "@/components/forms/phone-field";
import { Button } from "@/components/ui/button";
import { ChoiceChips } from "@/components/ui/chips";
import { Notice } from "@/components/ui/feedback";
import { TextField } from "@/components/ui/fields";
import { Screen } from "@/components/ui/screen";
import { Text } from "@/components/ui/text";
import { track } from "@/lib/analytics/events";
import { isSignedOutError } from "@/lib/api/errors";
import { leaveAmbrace } from "@/lib/auth/session";
import { saveProfile } from "@/lib/api/me";
import { ME_KEY } from "@/lib/hooks/use-me";
import {
  EMPTY_DRAFT,
  hasErrors,
  NAME_MAX_LENGTH,
  type ProfileDraft,
  type ProfileErrors,
  SCHOOL_ADDRESS_MAX_LENGTH,
  SCHOOL_NAME_MAX_LENGTH,
  suggestedName,
  toProfileUpdate,
  validateOptional,
  validateRequired,
} from "@/lib/onboarding/profile-form";
import { useTheme } from "@/theme/theme";
import { radius, spacing } from "@/theme/tokens";
import {
  type AccountType,
  BOARD_LABELS,
  BOARDS,
  CLASS_LEVELS,
  type Me,
} from "@/types/profile";

type Step = "who" | "basics" | "extras";

const CLASS_OPTIONS = CLASS_LEVELS.map((level) => ({
  value: level,
  label: String(level),
}));
const BOARD_OPTIONS = BOARDS.map((board) => ({
  value: board,
  label: BOARD_LABELS[board],
}));

function saveErrorMessage(error: unknown): string {
  return isSignedOutError(error)
    ? "Your session has ended. Sign in again to carry on."
    : "We couldn't save that. Check your connection and try again.";
}

/**
 * First-run setup. The required details are saved at the end of step two,
 * so a student who closes the app on the optional step is still set up.
 * Until the last step is answered the saved profile is held back from the
 * rest of the app, which would otherwise swap this screen for home.
 */
export default function OnboardingScreen() {
  const queryClient = useQueryClient();
  // Saved without touching the shared profile cache: see the note above.
  const save = useMutation({ mutationFn: saveProfile });
  const [step, setStep] = useState<Step>("who");
  const [draft, setDraft] = useState<ProfileDraft>(EMPTY_DRAFT);
  const [errors, setErrors] = useState<ProfileErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [extrasPending, setExtrasPending] = useState(false);
  const saved = useRef<Me | null>(null);
  const nameTouched = useRef(false);

  const patch = (changes: Partial<ProfileDraft>) =>
    setDraft((current) => ({ ...current, ...changes }));

  // A first guess at the name, so nobody retypes what the account knows.
  useEffect(() => {
    let cancelled = false;
    fetchUserAttributes()
      .then((attributes) => {
        const name = suggestedName(attributes);
        if (!cancelled && name && !nameTouched.current) patch({ name });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // The phone's back button steps back through the form instead of leaving it.
  useEffect(() => {
    const subscription = BackHandler.addEventListener(
      "hardwareBackPress",
      () => {
        if (step === "basics") {
          setStep("who");
          return true;
        }
        return step === "extras";
      },
    );
    return () => subscription.remove();
  }, [step]);

  const finish = (me: Me) => queryClient.setQueryData(ME_KEY, me);

  const saveBasics = async () => {
    const found = validateRequired(draft);
    setErrors(found);
    setFormError(null);
    if (hasErrors(found)) return;
    try {
      const me = await save.mutateAsync(
        toProfileUpdate(draft, { includeOptional: false }),
      );
      track("onboarding_completed", {
        account_type: draft.accountType,
        class_level: draft.accountType === "student" ? draft.classLevel : null,
      });
      if (draft.accountType === "student") {
        saved.current = me;
        setStep("extras");
      } else {
        finish(me);
      }
    } catch (error) {
      setFormError(saveErrorMessage(error));
    }
  };

  const saveExtras = async () => {
    const found = validateOptional(draft);
    setErrors(found);
    setFormError(null);
    if (hasErrors(found)) return;
    setExtrasPending(true);
    try {
      const me = await save.mutateAsync(
        toProfileUpdate(draft, { includeOptional: true }),
      );
      track("onboarding_extras_saved", {
        board: draft.board,
        has_school: Boolean(draft.schoolName.trim()),
      });
      finish(me);
    } catch (error) {
      setFormError(saveErrorMessage(error));
    } finally {
      setExtrasPending(false);
    }
  };

  const totalSteps = draft.accountType === "teacher" ? 2 : 3;
  const stepNumber = step === "who" ? 1 : step === "basics" ? 2 : 3;
  const firstName = draft.name.trim().split(/\s+/)[0] ?? "";

  if (step === "who") {
    return (
      <Screen
        footer={
          <Button
            variant="ghost"
            label="Sign out"
            onPress={() => void leaveAmbrace()}
          />
        }
      >
        <Progress step={stepNumber} total={totalSteps} />
        <Text variant="display">Welcome to Ambrace</Text>
        <Text tone="muted">
          Who will be using this account? You can change it later in Settings.
        </Text>
        <WhoCard
          icon="book-open"
          title="I'm a student"
          body="Practise vivas and see how you're doing."
          onPress={() => choose("student")}
        />
        <WhoCard
          icon="users"
          title="I'm a teacher"
          body="Set vivas for your class and read their reports."
          onPress={() => choose("teacher")}
        />
      </Screen>
    );
  }

  if (step === "basics") {
    const student = draft.accountType === "student";
    return (
      <Screen
        footer={
          <>
            <Button
              label={student ? "Continue" : "Finish"}
              busyLabel="Saving…"
              busy={save.isPending}
              onPress={saveBasics}
            />
            <Button
              variant="ghost"
              label="Back"
              disabled={save.isPending}
              onPress={() => setStep("who")}
            />
          </>
        }
      >
        <Progress step={stepNumber} total={totalSteps} />
        <Text variant="display">Let&apos;s get you set up</Text>
        <Text tone="muted">
          {student
            ? "Two quick things, so your examiner knows who they're talking to and what to ask."
            : "Your students will see this name on the vivas you set."}
        </Text>
        {formError ? <Notice tone="danger">{formError}</Notice> : null}
        <TextField
          label="What should we call you?"
          value={draft.name}
          onChangeText={(name) => {
            nameTouched.current = true;
            patch({ name });
          }}
          error={errors.name}
          hint={
            student
              ? "Your examiner will greet you by this name."
              : "For example, Mrs Sharma."
          }
          maxLength={NAME_MAX_LENGTH}
          autoCapitalize="words"
          autoComplete="name"
          textContentType="name"
        />
        <PhoneField
          country={draft.phoneCountry}
          number={draft.phoneNumber}
          onChange={({ country, number }) =>
            patch({ phoneCountry: country, phoneNumber: number })
          }
          error={errors.phoneNumber}
        />
        {student ? (
          <ChoiceChips
            legend="Which class are you in?"
            options={CLASS_OPTIONS}
            value={draft.classLevel}
            onChange={(classLevel) => patch({ classLevel })}
            error={errors.classLevel}
          />
        ) : null}
      </Screen>
    );
  }

  return (
    <Screen
      footer={
        <>
          <Button
            label="Finish"
            busyLabel="Saving…"
            busy={extrasPending}
            onPress={saveExtras}
          />
          <Button
            variant="ghost"
            label="Skip for now"
            disabled={extrasPending}
            onPress={() => saved.current && finish(saved.current)}
          />
        </>
      }
    >
      <Progress step={stepNumber} total={totalSteps} />
      <Text variant="display">A little more, if you like</Text>
      <Text tone="muted">
        You&apos;re all set{firstName ? `, ${firstName}` : ""}. These help us
        match questions to your syllabus. Skip them now and add them whenever
        you want.
      </Text>
      {formError ? <Notice tone="danger">{formError}</Notice> : null}
      <ChoiceChips
        legend="Your board"
        options={BOARD_OPTIONS}
        value={draft.board}
        onChange={(board) => patch({ board })}
        clearable
        columns={2}
      />
      <TextField
        label="School name"
        optional
        value={draft.schoolName}
        onChangeText={(schoolName) => patch({ schoolName })}
        error={errors.schoolName}
        maxLength={SCHOOL_NAME_MAX_LENGTH}
        autoCapitalize="words"
      />
      <TextField
        label="School address"
        optional
        value={draft.schoolAddress}
        onChangeText={(schoolAddress) => patch({ schoolAddress })}
        error={errors.schoolAddress}
        maxLength={SCHOOL_ADDRESS_MAX_LENGTH}
        multiline
      />
    </Screen>
  );

  function choose(accountType: AccountType) {
    patch({ accountType, classLevel: null });
    setErrors({});
    setStep("basics");
  }
}

function Progress({ step, total }: { step: number; total: number }) {
  const { colors } = useTheme();
  return (
    <View
      style={styles.progress}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={`Step ${step} of ${total}`}
      accessibilityValue={{ min: 1, max: total, now: step }}
    >
      <View style={styles.segments}>
        {Array.from({ length: total }, (_, index) => (
          <View
            key={index}
            style={[
              styles.segment,
              { backgroundColor: index < step ? colors.ember : colors.border },
            ]}
          />
        ))}
      </View>
      <Text variant="label" tone="muted">
        Step {step} of {total}
      </Text>
    </View>
  );
}

function WhoCard({
  icon,
  title,
  body,
  onPress,
}: {
  icon: "book-open" | "users";
  title: string;
  body: string;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${body}`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: colors.card,
          borderColor: pressed ? colors.foreground : colors.border,
        },
      ]}
    >
      <View style={[styles.cardIcon, { backgroundColor: colors.muted }]}>
        <Feather name={icon} size={22} color={colors.foreground} />
      </View>
      <View style={styles.cardText}>
        <Text variant="heading">{title}</Text>
        <Text variant="small" tone="muted">
          {body}
        </Text>
      </View>
      <Feather name="chevron-right" size={20} color={colors.mutedForeground} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  progress: { gap: spacing.sm, marginBottom: spacing.sm },
  segments: { flexDirection: "row", gap: spacing.xs + 2 },
  segment: { flex: 1, height: 4, borderRadius: radius.pill },
  card: {
    minHeight: 88,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.md,
    borderWidth: 1,
    borderRadius: radius.lg,
  },
  cardIcon: {
    width: 48,
    height: 48,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  cardText: { flex: 1, gap: 2 },
});
