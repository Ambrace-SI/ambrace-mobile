import { Feather } from "@expo/vector-icons";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { fetchUserAttributes } from "aws-amplify/auth";
import { useEffect, useRef, useState } from "react";
import {
  BackHandler,
  Keyboard,
  Pressable,
  StyleSheet,
  View,
} from "react-native";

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
import { MIN_TOUCH_TARGET, radius, spacing } from "@/theme/tokens";
import {
  type AccountType,
  BOARD_LABELS,
  BOARDS,
  CLASS_LEVELS,
  type Me,
} from "@/types/profile";

type Step = "who" | "name" | "phone" | "class" | "board" | "school";

/** One question per screen. Board and school are optional and come last. */
const STEPS: Record<AccountType, Step[]> = {
  student: ["who", "name", "phone", "class", "board", "school"],
  teacher: ["who", "name", "phone"],
};
/** The answer that completes the required details, which are saved there. */
const LAST_REQUIRED: Record<AccountType, Step> = {
  student: "class",
  teacher: "phone",
};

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

/** The problems with the one answer this step asks for. */
function errorsFor(step: Step, draft: ProfileDraft): ProfileErrors {
  if (step === "school") return validateOptional(draft);
  const field =
    step === "name"
      ? "name"
      : step === "phone"
        ? "phoneNumber"
        : step === "class"
          ? "classLevel"
          : null;
  const problem = field ? validateRequired(draft)[field] : undefined;
  return field && problem ? { [field]: problem } : {};
}

/**
 * First-run setup. The required details are saved as soon as the last of
 * them is answered, so a student who closes the app on an optional question
 * is still set up. Until the last question is answered the saved profile is
 * held back from the rest of the app, which would otherwise swap this screen
 * for home.
 */
export default function OnboardingScreen() {
  const queryClient = useQueryClient();
  const { colors } = useTheme();
  // Saved without touching the shared profile cache: see the note above.
  const save = useMutation({ mutationFn: saveProfile });
  const [step, setStep] = useState<Step>("who");
  const [draft, setDraft] = useState<ProfileDraft>(EMPTY_DRAFT);
  const [errors, setErrors] = useState<ProfileErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const nameTouched = useRef(false);

  const steps = STEPS[draft.accountType];
  const at = steps.indexOf(step);
  const last = at === steps.length - 1;
  const student = draft.accountType === "student";
  // Once the required details are saved there is no going back over them.
  const canGoBack =
    at > 0 && steps[at - 1] !== LAST_REQUIRED[draft.accountType];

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

  const goBack = () => {
    setErrors({});
    setFormError(null);
    setStep(steps[at - 1]);
  };

  // The phone's back button steps back through the questions instead of
  // leaving them.
  useEffect(() => {
    const subscription = BackHandler.addEventListener(
      "hardwareBackPress",
      () => {
        if (canGoBack && !save.isPending) goBack();
        return at > 0;
      },
    );
    return () => subscription.remove();
    // `goBack` only reads the step this effect already depends on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at, canGoBack, save.isPending]);

  const next = async () => {
    const found = errorsFor(step, draft);
    setErrors(found);
    setFormError(null);
    if (hasErrors(found)) return;
    Keyboard.dismiss();

    const required = step === LAST_REQUIRED[draft.accountType];
    if (!required && !last) {
      setStep(steps[at + 1]);
      return;
    }
    let me: Me;
    try {
      me = await save.mutateAsync(
        toProfileUpdate(draft, { includeOptional: !required }),
      );
    } catch (error) {
      setFormError(saveErrorMessage(error));
      return;
    }
    if (required) {
      track("onboarding_completed", {
        account_type: draft.accountType,
        class_level: student ? draft.classLevel : null,
      });
    } else {
      track("onboarding_extras_saved", {
        board: draft.board,
        has_school: Boolean(draft.schoolName.trim()),
      });
    }
    if (last) queryClient.setQueryData(ME_KEY, me);
    else setStep(steps[at + 1]);
  };

  const choose = (accountType: AccountType) => {
    patch({ accountType, classLevel: null });
    setStep("name");
  };

  const heading: Record<Step, [title: string, description: string]> = {
    who: ["Welcome to Ambrace", "Who will be using this account?"],
    name: [
      "What should we call you?",
      student
        ? "Your examiner will greet you by this name."
        : "Your students will see this name on the vivas you set. For example, Mrs Sharma.",
    ],
    phone: [
      "What's your phone number?",
      "Your WhatsApp number, if you have one.",
    ],
    class: [
      "Which class are you in?",
      "Your examiner asks from your class's syllabus.",
    ],
    board: [
      "Which board do you follow?",
      "This helps match questions to your syllabus. You can skip it and add it later.",
    ],
    school: [
      "Where do you study?",
      "Both are optional. You can add them later from your profile.",
    ],
  };
  const [title, description] = heading[step];

  return (
    <Screen
      footer={
        step === "who" ? (
          <Button
            variant="ghost"
            label="Sign out"
            onPress={() => void leaveAmbrace()}
          />
        ) : (
          <Button
            label={
              last
                ? "Finish"
                : step === "board" && !draft.board
                  ? "Skip"
                  : "Continue"
            }
            busyLabel="Saving…"
            busy={save.isPending}
            onPress={next}
          />
        )
      }
    >
      <View style={styles.top}>
        {canGoBack ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back to the last question"
            disabled={save.isPending}
            onPress={goBack}
            style={styles.back}
          >
            <Feather name="arrow-left" size={22} color={colors.foreground} />
          </Pressable>
        ) : null}
        <View
          style={styles.segments}
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel={`Question ${at + 1} of ${steps.length}`}
          accessibilityValue={{ min: 1, max: steps.length, now: at + 1 }}
        >
          {steps.map((name, index) => (
            <View
              key={name}
              style={[
                styles.segment,
                {
                  backgroundColor:
                    index <= at ? colors.foreground : colors.muted,
                },
              ]}
            />
          ))}
        </View>
      </View>

      <View style={styles.heading}>
        <Text variant="display" accessibilityRole="header">
          {title}
        </Text>
        <Text tone="muted">{description}</Text>
      </View>
      {formError ? <Notice tone="danger">{formError}</Notice> : null}

      {/* Keyed by step so each question starts with its own focused field. */}
      <View key={step} style={styles.answer}>
        {step === "who" ? (
          <>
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
          </>
        ) : step === "name" ? (
          <TextField
            label="Your name"
            value={draft.name}
            onChangeText={(name) => {
              nameTouched.current = true;
              patch({ name });
            }}
            error={errors.name}
            maxLength={NAME_MAX_LENGTH}
            autoCapitalize="words"
            autoComplete="name"
            textContentType="name"
            autoFocus
            returnKeyType="next"
            onSubmitEditing={next}
          />
        ) : step === "phone" ? (
          <PhoneField
            country={draft.phoneCountry}
            number={draft.phoneNumber}
            onChange={({ country, number }) =>
              patch({ phoneCountry: country, phoneNumber: number })
            }
            error={errors.phoneNumber}
            autoFocus
          />
        ) : step === "class" ? (
          <ChoiceChips
            large
            legend={title}
            options={CLASS_OPTIONS}
            value={draft.classLevel}
            onChange={(classLevel) => patch({ classLevel })}
            error={errors.classLevel}
          />
        ) : step === "board" ? (
          <ChoiceChips
            large
            legend={title}
            options={BOARD_OPTIONS}
            value={draft.board}
            onChange={(board) => patch({ board })}
            clearable
            columns={2}
          />
        ) : (
          <>
            <TextField
              label="School name"
              optional
              value={draft.schoolName}
              onChangeText={(schoolName) => patch({ schoolName })}
              error={errors.schoolName}
              maxLength={SCHOOL_NAME_MAX_LENGTH}
              autoCapitalize="words"
              autoFocus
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
          </>
        )}
      </View>
    </Screen>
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
      android_ripple={{ color: colors.pill }}
      onPress={onPress}
      style={[styles.card, { backgroundColor: colors.card }]}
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
  top: {
    minHeight: MIN_TOUCH_TARGET,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  back: {
    width: MIN_TOUCH_TARGET,
    height: MIN_TOUCH_TARGET,
    marginLeft: -10,
    alignItems: "center",
    justifyContent: "center",
  },
  segments: { flex: 1, flexDirection: "row", gap: spacing.xs + 2 },
  segment: { flex: 1, height: 4, borderRadius: radius.pill },
  heading: { gap: spacing.xs },
  answer: { gap: spacing.md },
  card: {
    minHeight: 96,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    overflow: "hidden",
  },
  cardIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  cardText: { flex: 1, gap: 2 },
});
