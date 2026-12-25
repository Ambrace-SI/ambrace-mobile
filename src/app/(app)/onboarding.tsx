import { useMutation, useQueryClient } from "@tanstack/react-query";
import { fetchUserAttributes } from "aws-amplify/auth";
import { useEffect, useRef, useState } from "react";
import { BackHandler, Keyboard, StyleSheet, View } from "react-native";

import { SubjectsPicker } from "@/components/app/subjects-picker";
import {
  CONSENT_MISSING,
  ConsentCheck,
} from "@/components/forms/consent-check";
import { PhoneField } from "@/components/forms/phone-field";
import { Button } from "@/components/ui/button";
import { ChoiceChips } from "@/components/ui/chips";
import { Notice } from "@/components/ui/feedback";
import { TextField } from "@/components/ui/fields";
import { Icon, type IconName } from "@/components/ui/icon";
import { IconKey } from "@/components/ui/icon-key";
import { OptionKey } from "@/components/ui/option-key";
import { Screen } from "@/components/ui/screen";
import { Surface } from "@/components/ui/surface";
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
import { fonts, MIN_TOUCH_TARGET, radius, spacing } from "@/theme/tokens";
import {
  type AccountType,
  BOARD_LABELS,
  BOARDS,
  CLASS_LEVELS,
  CONSENT_VERSION,
  LANGUAGES,
  type Me,
} from "@/types/profile";

type Step =
  | "who"
  | "name"
  | "phone"
  | "class"
  | "language"
  | "subjects"
  | "board"
  | "school";

/**
 * One question per screen. Subjects, board and school are optional and come
 * last; they are saved together with the last answer. The
 * language has an answer already (English), so it is saved with the required
 * details and is never lost to a skipped optional step.
 */
const STEPS: Record<AccountType, Step[]> = {
  student: [
    "who",
    "name",
    "phone",
    "class",
    "language",
    "subjects",
    "board",
    "school",
  ],
  teacher: ["who", "name", "phone"],
};
/**
 * The answer that completes the required details. The consent box is under it,
 * and they are saved there.
 */
const LAST_REQUIRED: Record<AccountType, Step> = {
  student: "language",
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
  const [consented, setConsented] = useState(false);
  const [consentError, setConsentError] = useState<string | null>(null);
  const nameTouched = useRef(false);
  // The class's subjects arrive with the saved profile, which is why this
  // question comes after the required details.
  const [subjects, setSubjects] = useState<
    NonNullable<Me["curriculum"]>["subjects"]
  >([]);
  const [subjectIds, setSubjectIds] = useState<string[]>([]);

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
    if (step === LAST_REQUIRED[draft.accountType] && !consented) {
      setConsentError(CONSENT_MISSING);
      return;
    }
    Keyboard.dismiss();

    const required = step === LAST_REQUIRED[draft.accountType];
    if (!required && !last) {
      setStep(steps[at + 1]);
      return;
    }
    let me: Me;
    try {
      me = await save.mutateAsync(
        required
          ? {
              ...toProfileUpdate(draft, { includeOptional: false }),
              // Nothing is saved before the box is ticked.
              consent_version: CONSENT_VERSION,
            }
          : {
              ...toProfileUpdate(draft, { includeOptional: true }),
              subject_ids: subjectIds,
            },
      );
    } catch (error) {
      setFormError(saveErrorMessage(error));
      return;
    }
    if (required) {
      track("onboarding_completed", {
        account_type: draft.accountType,
        class_level: student ? draft.classLevel : null,
        language: student ? draft.preferredLanguage : null,
      });
    } else {
      track("onboarding_extras_saved", {
        board: draft.board,
        has_school: Boolean(draft.schoolName.trim()),
      });
    }
    if (last) {
      queryClient.setQueryData(ME_KEY, me);
      return;
    }
    setSubjects(me.curriculum?.subjects ?? []);
    setStep(steps[at + 1]);
  };

  const choose = (accountType: AccountType) => {
    // Students and teachers agree to different sentences.
    if (accountType !== draft.accountType) setConsented(false);
    setConsentError(null);
    patch({ accountType, classLevel: null });
    setStep("name");
  };

  const heading: Record<Step, [title: string, description: string]> = {
    who: ["Welcome to Ambrace", "Who will be using this account?"],
    name: [
      "What should we call you?",
      student
        ? "Ambrace will greet you by this name."
        : "Your students will see this name on the vivas you set. For example, Mrs Sharma.",
    ],
    phone: [
      "What's your phone number?",
      "Your WhatsApp number, if you have one.",
    ],
    class: [
      "Which class are you in?",
      "Ambrace asks from your class's syllabus.",
    ],
    language: [
      "Which language should we talk in?",
      "Ambrace will talk with you in this language. You can mix Hindi and English while you answer, and change it anytime from Home.",
    ],
    subjects: [
      "Which subjects do you study?",
      "Home will show only these. You can skip it and choose them later from your profile.",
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
      ground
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
                : (step === "board" && !draft.board) ||
                    (step === "subjects" && subjectIds.length === 0)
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
          <IconKey
            icon="arrow_back"
            accessibilityLabel="Back to the last question"
            disabled={save.isPending}
            onPress={goBack}
          />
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
                    index <= at ? colors.foreground : colors.hairline,
                },
              ]}
            />
          ))}
        </View>
      </View>

      <View style={styles.heading}>
        <Text accessibilityRole="header" style={styles.title}>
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
              icon="menu_book"
              title="I'm a student"
              body="Practise vivas and see how you're doing."
              onPress={() => choose("student")}
            />
            <WhoCard
              icon="groups"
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
        ) : step === "language" ? (
          <View
            accessibilityRole="radiogroup"
            accessibilityLabel={title}
            style={styles.languages}
          >
            {LANGUAGES.map((language) => {
              const selected = draft.preferredLanguage === language.id;
              return (
                <OptionKey
                  key={language.id}
                  title={language.label}
                  subtitle={language.detail}
                  accessibilityRole="radio"
                  accessibilityLabel={`${language.label}, ${language.detail}`}
                  selected={selected}
                  haptic
                  onPress={() => patch({ preferredLanguage: language.id })}
                />
              );
            })}
          </View>
        ) : step === "subjects" ? (
          <SubjectsPicker
            subjects={subjects}
            value={subjectIds}
            onChange={setSubjectIds}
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
        {step === LAST_REQUIRED[draft.accountType] ? (
          <ConsentCheck
            accountType={draft.accountType}
            checked={consented}
            onChange={(checked) => {
              setConsented(checked);
              setConsentError(null);
            }}
            error={consentError}
          />
        ) : null}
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
  icon: IconName;
  title: string;
  body: string;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <OptionKey
      title={title}
      subtitle={body}
      accessibilityLabel={`${title}. ${body}`}
      haptic
      leading={
        <Surface look="sunkenSmall" radius="md" style={styles.well}>
          <Icon name={icon} size={22} />
        </Surface>
      }
      trailing={
        <Icon name="chevron_right" size={20} color={colors.mutedForeground} />
      }
      onPress={onPress}
      style={styles.who}
    />
  );
}

const styles = StyleSheet.create({
  top: {
    minHeight: MIN_TOUCH_TARGET,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  segments: { flex: 1, flexDirection: "row", gap: spacing.xs + 2 },
  segment: { flex: 1, height: 4, borderRadius: radius.pill },
  heading: { gap: spacing.xs, paddingHorizontal: spacing.xs },
  title: { fontFamily: fonts.headingLight, fontSize: 30, lineHeight: 38 },
  answer: { gap: spacing.md },
  who: { minHeight: 88 },
  languages: { gap: spacing.sm },
  well: {
    width: 48,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
  },
});
