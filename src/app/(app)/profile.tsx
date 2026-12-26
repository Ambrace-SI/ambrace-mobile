import * as Application from "expo-application";
import { useRouter } from "expo-router";
import { type ReactNode, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";

import { openPrivacyPolicy } from "@/components/app/privacy-policy-link";
import { SubjectsPicker } from "@/components/app/subjects-picker";
import { PasswordChecklist } from "@/components/auth/password-checklist";
import { PhoneField } from "@/components/forms/phone-field";
import { Button } from "@/components/ui/button";
import { ChoiceChips } from "@/components/ui/chips";
import { Notice, toast } from "@/components/ui/feedback";
import { PasswordField, TextField } from "@/components/ui/fields";
import { Icon } from "@/components/ui/icon";
import { Keycap } from "@/components/ui/keycap";
import { OptionKey } from "@/components/ui/option-key";
import { Screen, TopBar } from "@/components/ui/screen";
import { ConfirmSheet, Sheet, SheetActions } from "@/components/ui/sheet";
import { Text } from "@/components/ui/text";
import { Tray } from "@/components/ui/tray";
import { httpStatus, refusalReason } from "@/lib/api/errors";
import { changePassword } from "@/lib/auth/account";
import { authErrorName } from "@/lib/auth/errors";
import { isPasswordAcceptable } from "@/lib/auth/password";
import { DELETE_ACCOUNT_PATH } from "@/lib/auth/routes";
import { leaveAmbrace } from "@/lib/auth/session";
import type { CurriculumSubject } from "@/lib/curriculum/types";
import { useChangeProfile, useMe, useSaveProfile } from "@/lib/hooks/use-me";
import { useSignInAccount } from "@/lib/hooks/use-sign-in-account";
import {
  draftFromProfile,
  toE164,
  formatPhone,
  hasErrors,
  NAME_MAX_LENGTH,
  SCHOOL_ADDRESS_MAX_LENGTH,
  SCHOOL_NAME_MAX_LENGTH,
  toProfileUpdate,
  validateOptional,
  validateRequired,
  type ProfileDraft,
  type ProfileErrors,
} from "@/lib/onboarding/profile-form";
import { useTheme, type ThemePreference } from "@/theme/theme";
import { fonts, MIN_TOUCH_TARGET, radius, spacing } from "@/theme/tokens";
import { firstNameOf } from "@/features/home/home-view";
import {
  BOARD_LABELS,
  BOARDS,
  CLASS_LEVELS,
  type Profile,
} from "@/types/profile";

type Field = "name" | "phone" | "class" | "board" | "school" | "address";

const FIELDS: Record<Field, { label: string; title: string; hint: string }> = {
  name: {
    label: "Name",
    title: "Change your name",
    hint: "Ambrace will greet you by this name.",
  },
  phone: {
    label: "WhatsApp / phone number",
    title: "Change your number",
    hint: "We use it to reach you about your account.",
  },
  class: {
    label: "Class",
    title: "Change your class",
    hint: "Your next viva will offer this class's subjects. Past reports stay as they are.",
  },
  board: {
    label: "Board",
    title: "Choose your board",
    hint: "Press your board again to clear it.",
  },
  school: {
    label: "School",
    title: "Change your school",
    hint: "Leave it empty to remove it.",
  },
  address: {
    label: "School address",
    title: "Change your school address",
    hint: "Leave it empty to remove it.",
  },
};

const THEMES: { value: ThemePreference; label: string; detail: string }[] = [
  { value: "light", label: "Light", detail: "Paper, for reading and writing." },
  { value: "dark", label: "Dark", detail: "Ink, easier on the eyes at night." },
  { value: "system", label: "Device", detail: "Follows your phone." },
];

/** The student's own details, how the app looks, and the way out. */
export default function ProfileScreen() {
  const { colors, preference, setPreference } = useTheme();
  const router = useRouter();
  const { data: me } = useMe();
  const account = useSignInAccount();
  const [editing, setEditing] = useState<Field | null>(null);
  const [choosingSubjects, setChoosingSubjects] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [confirmingSignOut, setConfirmingSignOut] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const profile = me?.profile;
  const subjects = me?.curriculum?.subjects ?? [];
  const mine = subjects.filter((subject) =>
    profile?.subject_ids?.includes(subject.id),
  );

  return (
    <>
      <Screen ground bar={<TopBar title="Profile" />}>
        <View style={styles.who}>
          <View style={[styles.avatar, { backgroundColor: colors.primary }]}>
            <Text style={[styles.initial, { color: colors.primaryForeground }]}>
              {firstNameOf(profile?.name ?? "").charAt(0)}
            </Text>
          </View>
          <View style={styles.whoText}>
            <Text
              accessibilityRole="header"
              numberOfLines={2}
              style={styles.name}
            >
              {profile?.name ?? "Your profile"}
            </Text>
            {profile?.class_level != null ? (
              <Text variant="small" tone="muted">
                Class {profile.class_level}
              </Text>
            ) : null}
          </View>
        </View>

        {profile ? (
          <Group title="Profile" detail="What Ambrace knows about you.">
            <Row
              label="Name"
              value={profile.name}
              onPress={() => setEditing("name")}
            />
            <Row
              label="WhatsApp / phone number"
              value={
                profile.phone_number ? formatPhone(profile.phone_number) : null
              }
              onPress={() => setEditing("phone")}
            />
            <Row
              label="Class"
              value={
                profile.class_level === null
                  ? null
                  : `Class ${profile.class_level}`
              }
              onPress={() => setEditing("class")}
            />
            {subjects.length ? (
              <Row
                label="My subjects"
                value={
                  mine.length
                    ? mine.map((subject) => subject.name).join(", ")
                    : "Every subject"
                }
                onPress={() => setChoosingSubjects(true)}
              />
            ) : null}
            <Row
              label="Board"
              value={profile.board ? BOARD_LABELS[profile.board] : null}
              onPress={() => setEditing("board")}
            />
            <Row
              label="School"
              value={profile.school_name}
              onPress={() => setEditing("school")}
            />
            <Row
              label="School address"
              value={profile.school_address}
              onPress={() => setEditing("address")}
            />
          </Group>
        ) : null}

        <View style={styles.group}>
          <Text
            variant="label"
            tone="muted"
            accessibilityRole="header"
            style={styles.inset}
          >
            Appearance
          </Text>
          <View
            accessibilityRole="radiogroup"
            accessibilityLabel="Theme"
            style={styles.themes}
          >
            {THEMES.map((theme) => {
              const selected = preference === theme.value;
              return (
                <Keycap
                  key={theme.value}
                  accessibilityRole="radio"
                  accessibilityLabel={`${theme.label}. ${theme.detail}`}
                  selected={selected}
                  onPress={() => setPreference(theme.value)}
                  style={styles.theme}
                >
                  <Text variant="label" tone={selected ? "default" : "muted"}>
                    {theme.label}
                  </Text>
                  {selected ? (
                    <View
                      style={[styles.point, { backgroundColor: colors.ember }]}
                    />
                  ) : null}
                </Keycap>
              );
            })}
          </View>
        </View>

        <Group title="Account" detail="How you sign in.">
          <Row label="Email" value={account.data?.email ?? "Not available"} />
          {account.data?.method === "google" ? (
            <Row label="Google" value="Connected" />
          ) : (
            <Row
              label="Password"
              value="Change password"
              onPress={() => setChangingPassword(true)}
            />
          )}
        </Group>

        <OptionKey
          title="Privacy policy"
          subtitle="How Ambrace looks after your information."
          accessibilityRole="link"
          accessibilityHint="Opens in your browser"
          look="flat"
          trailing={
            <Icon
              name="chevron_right"
              size={20}
              color={colors.mutedForeground}
            />
          }
          onPress={openPrivacyPolicy}
          style={styles.privacy}
        />

        <OptionKey
          title="Sign out"
          look="flat"
          leading={<Icon name="logout" size={20} color={colors.destructive} />}
          onPress={() => setConfirmingSignOut(true)}
          style={styles.signOut}
        />

        {/* Last, and apart from Sign out: the one step that cannot be undone. */}
        <OptionKey
          title="Delete account"
          subtitle="Deletes your account and everything in it, for good."
          look="flat"
          leading={<Icon name="delete" size={20} color={colors.destructive} />}
          onPress={() => router.push(DELETE_ACCOUNT_PATH)}
          style={styles.deleteAccount}
        />

        <Text variant="small" tone="muted" center>
          Ambrace {Application.nativeApplicationVersion ?? ""}
        </Text>
      </Screen>

      {profile && editing ? (
        <EditSheet
          field={editing}
          profile={profile}
          onClose={() => setEditing(null)}
        />
      ) : null}
      {profile && choosingSubjects ? (
        <SubjectsSheet
          profile={profile}
          subjects={subjects}
          onClose={() => setChoosingSubjects(false)}
        />
      ) : null}
      {changingPassword ? (
        <PasswordSheet onClose={() => setChangingPassword(false)} />
      ) : null}
      <ConfirmSheet
        visible={confirmingSignOut}
        onClose={() => setConfirmingSignOut(false)}
        title="Sign out?"
        description="Your reports stay in your account. You can sign back in any time."
        confirmLabel="Sign out"
        cancelLabel="Stay signed in"
        busy={leaving}
        onConfirm={() => {
          setLeaving(true);
          void leaveAmbrace();
        }}
      />
    </>
  );
}

function Group({
  title,
  detail,
  children,
}: {
  title: string;
  detail: string;
  children: ReactNode;
}) {
  return (
    <View style={styles.group}>
      <View style={styles.inset}>
        <Text variant="label" tone="muted" accessibilityRole="header">
          {title}
        </Text>
        <Text variant="small" tone="muted">
          {detail}
        </Text>
      </View>
      <Tray>{children}</Tray>
    </View>
  );
}

function Row({
  label,
  value,
  onPress,
}: {
  label: string;
  value: string | null;
  onPress?: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole={onPress ? "button" : "text"}
      accessibilityLabel={`${label}: ${value ?? "not added"}`}
      accessibilityHint={onPress ? "Opens to change" : undefined}
      disabled={!onPress}
      android_ripple={{ color: colors.pill }}
      onPress={onPress}
      style={styles.row}
    >
      <View style={styles.rowText}>
        <Text variant="small" tone="muted">
          {label}
        </Text>
        <Text tone={value ? "default" : "muted"} numberOfLines={2}>
          {value ?? "Add"}
        </Text>
      </View>
      {onPress ? (
        <Icon name="chevron_right" size={20} color={colors.mutedForeground} />
      ) : null}
    </Pressable>
  );
}

/** One profile detail, edited on its own. */
function EditSheet({
  field,
  profile,
  onClose,
}: {
  field: Field;
  profile: Profile;
  onClose: () => void;
}) {
  const save = useSaveProfile();
  const change = useChangeProfile();
  const [draft, setDraft] = useState<ProfileDraft>(() =>
    draftFromProfile(profile),
  );
  const [errors, setErrors] = useState<ProfileErrors>({});
  const [failure, setFailure] = useState<string | null>(null);
  const { label, title, hint } = FIELDS[field];
  const set = (change: Partial<ProfileDraft>) => {
    setDraft((current) => ({ ...current, ...change }));
    setErrors({});
  };

  const outcome = {
    onSuccess: () => {
      toast.success(`${label} updated.`);
      onClose();
    },
    onError: (error: unknown) =>
      setFailure(
        httpStatus(error) === 401
          ? "Your session has ended. Sign in again."
          : "We couldn't save that. Check your connection and try again.",
      ),
  };

  /** The number is sent alone, so only the number is checked. */
  const submitPhone = () => {
    const { phoneNumber } = validateRequired(draft);
    setErrors({ phoneNumber });
    const phone_number = toE164(draft.phoneNumber, draft.phoneCountry);
    if (phoneNumber || !phone_number) return;
    if (phone_number === profile.phone_number) return onClose();
    setFailure(null);
    change.mutate({ phone_number }, outcome);
  };

  /** Every other detail goes with the rest of the profile. */
  const submit = () => {
    const found = { ...validateRequired(draft), ...validateOptional(draft) };
    setErrors(found);
    if (hasErrors(found)) return;
    // The language is changed on Home, so it is left out here and the server
    // keeps the saved one.
    const { preferred_language: _, ...update } = toProfileUpdate(draft, {
      includeOptional: true,
    });
    const { preferred_language: __, ...before } = toProfileUpdate(
      draftFromProfile(profile),
      { includeOptional: true },
    );
    if (JSON.stringify(update) === JSON.stringify(before)) {
      onClose();
      return;
    }
    setFailure(null);
    save.mutate(update, outcome);
  };

  return (
    <Sheet visible onClose={onClose} title={title} description={hint}>
      {failure ? <Notice tone="danger">{failure}</Notice> : null}
      {field === "name" ? (
        <TextField
          label="Name"
          value={draft.name}
          onChangeText={(name) => set({ name })}
          error={errors.name}
          maxLength={NAME_MAX_LENGTH}
          autoCapitalize="words"
          autoComplete="name"
          autoFocus
        />
      ) : field === "phone" ? (
        <PhoneField
          country={draft.phoneCountry}
          number={draft.phoneNumber}
          onChange={({ country, number }) =>
            set({ phoneCountry: country, phoneNumber: number })
          }
          error={errors.phoneNumber}
          autoFocus
        />
      ) : field === "class" ? (
        <ChoiceChips
          legend="Your class"
          options={CLASS_LEVELS.map((level) => ({
            value: level,
            label: String(level),
          }))}
          value={draft.classLevel}
          onChange={(classLevel) => set({ classLevel })}
          error={errors.classLevel}
        />
      ) : field === "board" ? (
        <ChoiceChips
          legend="Board"
          options={BOARDS.map((board) => ({
            value: board,
            label: BOARD_LABELS[board],
          }))}
          value={draft.board}
          onChange={(board) => set({ board })}
          clearable
          columns={2}
        />
      ) : field === "school" ? (
        <TextField
          label="School"
          value={draft.schoolName}
          onChangeText={(schoolName) => set({ schoolName })}
          error={errors.schoolName}
          maxLength={SCHOOL_NAME_MAX_LENGTH}
          autoCapitalize="words"
          autoFocus
        />
      ) : (
        <TextField
          label="School address"
          value={draft.schoolAddress}
          onChangeText={(schoolAddress) => set({ schoolAddress })}
          error={errors.schoolAddress}
          maxLength={SCHOOL_ADDRESS_MAX_LENGTH}
          multiline
          autoFocus
        />
      )}
      <SheetActions onCancel={onClose}>
        <Button
          label="Save"
          busyLabel="Saving…"
          busy={save.isPending || change.isPending}
          onPress={field === "phone" ? submitPhone : submit}
        />
      </SheetActions>
    </Sheet>
  );
}

/** The subjects Home offers, chosen from the class's list. */
function SubjectsSheet({
  profile,
  subjects,
  onClose,
}: {
  profile: Profile;
  subjects: readonly CurriculumSubject[];
  onClose: () => void;
}) {
  const save = useChangeProfile();
  const classLevel = profile.class_level;
  const [choice, setChoice] = useState<{
    classLevel: number | null;
    ids: string[];
  }>();
  // Ticks belong to the class they were made for. If it changes on another
  // device, start again from what is saved for the new one.
  const ticked =
    choice?.classLevel === classLevel
      ? choice.ids
      : subjects
          .filter((subject) => profile.subject_ids?.includes(subject.id))
          .map((subject) => subject.id);

  const submit = () => {
    if (classLevel === null) return;
    save.mutate(
      { subject_ids: ticked, expected_class_level: classLevel },
      {
        onSuccess: () => {
          toast.success("My subjects updated.");
          onClose();
        },
      },
    );
  };

  return (
    <Sheet
      visible
      onClose={onClose}
      title="Choose your subjects"
      description={`Home will show only the subjects you study in Class ${profile.class_level}.`}
    >
      {save.isError ? (
        <Notice tone="danger">
          {refusalReason(save.error) ??
            "We couldn't save that. Check your connection and try again."}
        </Notice>
      ) : null}
      <ScrollView
        style={styles.subjects}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.subjectsContent}
      >
        <SubjectsPicker
          subjects={subjects}
          value={ticked}
          onChange={(ids) => setChoice({ classLevel, ids })}
        />
      </ScrollView>
      <SheetActions onCancel={onClose}>
        <Button
          label="Save"
          busyLabel="Saving…"
          busy={save.isPending}
          onPress={submit}
        />
      </SheetActions>
    </Sheet>
  );
}

function PasswordSheet({ onClose }: { onClose: () => void }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!current) return setError("Enter your current password.");
    if (!isPasswordAcceptable(next))
      return setError(
        "Your new password doesn't meet all the rules below yet.",
      );
    if (next === current)
      return setError("Choose a password different from your current one.");
    setError(null);
    setBusy(true);
    try {
      await changePassword(current, next);
      toast.success("Password changed.");
      onClose();
    } catch (failure) {
      setError(
        authErrorName(failure) === "NotAuthorizedException"
          ? "That isn't your current password."
          : authErrorName(failure) === "LimitExceededException"
            ? "Too many tries. Wait a while, then try again."
            : "We couldn't change your password. Check your connection and try again.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      visible
      onClose={onClose}
      title="Change password"
      description="Enter the password you use now, then choose a new one."
    >
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <PasswordField
        label="Current password"
        value={current}
        onChangeText={setCurrent}
        autoComplete="current-password"
      />
      <PasswordField
        label="New password"
        value={next}
        onChangeText={setNext}
        autoComplete="new-password"
      />
      <PasswordChecklist password={next} />
      <SheetActions onCancel={onClose}>
        <Button
          label="Change password"
          busyLabel="Changing…"
          busy={busy}
          onPress={() => void submit()}
        />
      </SheetActions>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  group: { gap: 10, marginTop: spacing.sm },
  inset: { paddingHorizontal: spacing.xs },
  who: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingHorizontal: spacing.xs,
  },
  name: { fontFamily: fonts.headingRegular, fontSize: 22, lineHeight: 28 },
  initial: { fontFamily: fonts.heading, fontSize: 24, lineHeight: 30 },
  point: { width: 8, height: 8, borderRadius: radius.pill },
  privacy: { minHeight: 52, marginTop: spacing.sm },
  signOut: { minHeight: 52 },
  deleteAccount: { minHeight: 52 },
  whoText: { flex: 1, gap: 2 },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: "center",
    justifyContent: "center",
  },
  themes: { flexDirection: "row", gap: 10 },
  theme: {
    flex: 1,
    height: MIN_TOUCH_TARGET,
    flexDirection: "row",
    gap: spacing.sm,
  },
  row: {
    minHeight: MIN_TOUCH_TARGET + 12,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingHorizontal: spacing.md - spacing.xs,
    paddingVertical: spacing.sm + 2,
  },
  rowText: { flex: 1, gap: 2 },
  // The keys' shadows need room inside the list's own edges.
  subjects: { flexGrow: 0, margin: -spacing.sm },
  subjectsContent: { padding: spacing.sm },
});
