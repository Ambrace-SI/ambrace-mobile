import { useRouter } from "expo-router";
import { type ComponentRef, useCallback, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { MarkLoader } from "@/components/brand/mark-loader";
import { Notice } from "@/components/ui/feedback";
import { Icon } from "@/components/ui/icon";
import { IconKey } from "@/components/ui/icon-key";
import { Keycap } from "@/components/ui/keycap";
import { Text } from "@/components/ui/text";
import { track } from "@/lib/analytics/events";
import { VIVA_PATH } from "@/lib/auth/routes";
import { useMe, useSaveProfile } from "@/lib/hooks/use-me";
import { withLanguage } from "@/lib/onboarding/profile-form";
import { useVivaLaunch } from "@/lib/viva/launch";
import { useTheme } from "@/theme/theme";
import { fonts, radius, spacing } from "@/theme/tokens";
import {
  DEFAULT_LANGUAGE,
  languageOf,
  type Me,
  type Profile,
  type VivaLanguage,
} from "@/types/profile";

import { AppDrawer } from "./app-drawer";
import { Dial, DIAL_MAX, DIAL_MIN } from "./dial";
import { firstNameOf, homeView, type Step, teacherChipText } from "./home-view";
import { LanguageMenu } from "./language-menu";
import { PickerSheet } from "./picker-sheet";
import { SelectionDock } from "./selection-dock";
import { useHomeSelection } from "./use-home-selection";

/** The greeting and chips sit beside fixed keys, so they stop growing here. */
const MAX_TEXT_SCALE = 1.3;

export function HomeScreen() {
  const { colors } = useTheme();
  const { data: me } = useMe();
  const profile = me?.profile;

  if (!profile || profile.class_level === null) {
    return (
      <View style={[styles.waiting, { backgroundColor: colors.ground }]}>
        <MarkLoader label="Getting ready" />
      </View>
    );
  }
  return (
    <Home
      // The choice starts again whenever what is offered changes: another
      // class, a new catalog version, or a different set of "my subjects".
      // So a subject or topic that is no longer offered cannot stay chosen.
      key={[
        profile.class_level,
        me.curriculum?.catalog_version,
        profile.subject_ids,
      ].join("|")}
      profile={profile}
      classLevel={profile.class_level}
      curriculum={me.curriculum}
    />
  );
}

/**
 * Where a student lands: one dial, and under the thumb the three keys that
 * choose what to talk through and the key that starts it. Everything else
 * lives in the menu.
 */
function Home({
  profile,
  classLevel,
  curriculum,
}: {
  profile: Profile;
  classLevel: number;
  curriculum: Me["curriculum"];
}) {
  const router = useRouter();
  const { colors } = useTheme();
  const home = useHomeSelection(classLevel, curriculum, profile.subject_ids);
  const { setup, teacher, pending } = home;
  const lastError = useVivaLaunch((state) => state.lastError);
  const [menuOpen, setMenuOpen] = useState(false);
  const [languageOpen, setLanguageOpen] = useState(false);
  const saveLanguage = useSaveProfile();
  // While a new language is being saved, the profile still holds the old one,
  // and a viva reads its language from the profile. So until the save lands,
  // the key takes no second choice (two saves could finish out of order) and
  // Start waits. The choice itself shows at once.
  const savingLanguage = saveLanguage.isPending;
  const language = languageOf(
    savingLanguage && saveLanguage.variables?.preferred_language
      ? saveLanguage.variables.preferred_language
      : (profile.preferred_language ?? DEFAULT_LANGUAGE),
  );
  const chooseLanguage = (choice: VivaLanguage) => {
    if (savingLanguage) return;
    track("language_changed", { language: choice });
    saveLanguage.mutate(withLanguage(profile, choice));
  };
  const [step, setStep] = useState<Step | null>(null);
  const menuKey = useRef<ComponentRef<typeof View>>(null);

  const openMenu = useCallback(() => setMenuOpen(true), []);
  const closeMenu = useCallback(() => setMenuOpen(false), []);

  const view = homeView(home.choice);
  const waiting = pending[0];
  // The dial takes the room the words leave it, so a small phone gets a
  // smaller dial instead of words under the dock.
  const [dial, setDial] = useState(DIAL_MAX);

  // Pressing a key always means "my own choice": a teacher's viva is put
  // aside, and the step opens only as far as the student's own choice goes.
  const openStep = (wanted: Step) => {
    home.clearTeacher();
    const reachable =
      wanted === "subject" ||
      (wanted === "chapter" && setup.subject) ||
      (wanted === "topic" && setup.chapter);
    setStep(reachable ? wanted : "subject");
  };

  // Start with nothing ready opens the picker where the choice is missing,
  // so the key never just sits there unanswered.
  const start = () => {
    const { launch } = home;
    if (!launch) {
      openStep(setup.subject ? "chapter" : "subject");
      return;
    }
    // Every way in (the dock and the picker) comes through here.
    if (savingLanguage) return;
    setStep(null);
    useVivaLaunch.getState().setLastError(null);
    useVivaLaunch.getState().setLaunch(launch);
    router.push(VIVA_PATH);
  };

  const subjectsMissing =
    setup.catalog === "ready" && setup.subjects.length === 0;

  return (
    <AppDrawer
      open={menuOpen}
      onOpen={openMenu}
      onClose={closeMenu}
      swipeEnabled={step === null && !languageOpen}
      menuKey={menuKey}
      profile={profile}
      pending={pending}
      onNew={home.reset}
      onTeacherViva={(assignment) => home.loadTeacher(assignment.assignment_id)}
    >
      <SafeAreaView style={[styles.screen, { backgroundColor: colors.ground }]}>
        <View style={styles.bar}>
          <View>
            <IconKey
              ref={menuKey}
              icon="menu"
              accessibilityLabel={
                waiting
                  ? "Open menu, a viva from your teacher is waiting"
                  : "Open menu"
              }
              onPress={openMenu}
            />
            {waiting ? (
              <View
                pointerEvents="none"
                style={[styles.badge, { backgroundColor: colors.ember }]}
              />
            ) : null}
          </View>
          <Keycap
            accessibilityLabel={`Ambrace speaks: ${language.label}`}
            disabled={savingLanguage}
            onPress={() => setLanguageOpen(true)}
            style={styles.language}
          >
            <Icon name="translate" size={20} />
            <Text
              maxFontSizeMultiplier={MAX_TEXT_SCALE}
              style={styles.keyLabel}
            >
              {language.label}
            </Text>
            <Icon name="expand_more" size={18} color={colors.mutedForeground} />
          </Keycap>
        </View>

        {saveLanguage.isError ? (
          <Notice tone="danger" onDismiss={() => saveLanguage.reset()}>
            We couldn&apos;t change the language. Check your connection and try
            again.
          </Notice>
        ) : null}
        {lastError ? (
          <Notice
            tone="danger"
            onDismiss={() => useVivaLaunch.getState().setLastError(null)}
          >
            Your viva stopped. {lastError}
          </Notice>
        ) : null}
        {setup.catalog === "failed" ? (
          <Notice
            tone="danger"
            action={{ label: "Try again", onPress: setup.retryCatalog }}
          >
            We couldn&apos;t load your subjects.
          </Notice>
        ) : subjectsMissing ? (
          <Notice>There are no subjects for Class {classLevel} yet.</Notice>
        ) : null}

        <View style={styles.middle}>
          <Text
            accessibilityRole="header"
            maxFontSizeMultiplier={MAX_TEXT_SCALE}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.7}
            style={styles.greeting}
          >
            Hi {firstNameOf(profile.name)}, ready to talk?
          </Text>
          <View
            style={styles.dialSlot}
            onLayout={(event) =>
              setDial(Math.round(event.nativeEvent.layout.height))
            }
          >
            <Dial awake={view.ready} size={dial} />
          </View>
          <View style={styles.words}>
            <Text
              numberOfLines={2}
              maxFontSizeMultiplier={MAX_TEXT_SCALE}
              style={[styles.title, !view.ready && styles.titleQuiet]}
            >
              {view.title}
            </Text>
            {view.detail ? (
              <Text
                tone="muted"
                center
                numberOfLines={2}
                maxFontSizeMultiplier={MAX_TEXT_SCALE}
                style={styles.detail}
              >
                {view.detail}
              </Text>
            ) : null}
          </View>
          {teacher ? (
            <Keycap
              radius="pill"
              accessibilityLabel={`Set by your teacher in ${teacher.group_name}. Choose your own instead`}
              onPress={home.clearTeacher}
              style={styles.chip}
            >
              <Icon name="assignment" size={20} />
              <Text
                numberOfLines={1}
                maxFontSizeMultiplier={MAX_TEXT_SCALE}
                style={styles.chipLabel}
              >
                From {teacher.group_name}
              </Text>
              <Icon name="close" size={18} color={colors.mutedForeground} />
            </Keycap>
          ) : waiting ? (
            <Keycap
              radius="pill"
              accessibilityLabel={`From your teacher: ${teacherChipText(waiting)}`}
              accessibilityHint="Sets this viva up"
              onPress={() => home.loadTeacher(waiting.assignment_id)}
              style={styles.chip}
            >
              <Icon name="assignment" size={20} />
              <Text
                numberOfLines={1}
                maxFontSizeMultiplier={MAX_TEXT_SCALE}
                style={styles.chipLabel}
              >
                {teacherChipText(waiting)}
              </Text>
              <Icon
                name="chevron_right"
                size={20}
                color={colors.mutedForeground}
              />
            </Keycap>
          ) : null}
        </View>

        <SelectionDock
          keys={view.keys}
          onKey={openStep}
          canStart={home.launch !== null && !savingLanguage}
          startLabel={view.startLabel}
          onStart={start}
        />
      </SafeAreaView>

      <PickerSheet
        setup={setup}
        step={step}
        onStep={setStep}
        onClose={() => setStep(null)}
        onStart={start}
      />
      <LanguageMenu
        visible={languageOpen}
        value={language.id}
        onChoose={chooseLanguage}
        onClose={() => setLanguageOpen(false)}
      />
    </AppDrawer>
  );
}

const styles = StyleSheet.create({
  waiting: { flex: 1, alignItems: "center", justifyContent: "center" },
  screen: {
    flex: 1,
    paddingHorizontal: 14,
    paddingTop: spacing.md,
    paddingBottom: 18,
    gap: spacing.sm + spacing.xs,
  },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 2,
  },
  badge: {
    position: "absolute",
    top: 9,
    right: 9,
    width: 8,
    height: 8,
    borderRadius: radius.pill,
  },
  language: {
    flexDirection: "row",
    gap: spacing.xs + 2,
    height: 50,
    paddingLeft: 14,
    paddingRight: spacing.sm + spacing.xs,
  },
  keyLabel: { fontFamily: fonts.bodySemiBold, fontSize: 14, lineHeight: 20 },
  middle: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 20,
    paddingHorizontal: 6,
  },
  dialSlot: {
    flexBasis: DIAL_MAX,
    flexShrink: 1,
    minHeight: DIAL_MIN,
    maxHeight: DIAL_MAX,
    alignItems: "center",
    justifyContent: "center",
  },
  greeting: {
    alignSelf: "stretch",
    fontFamily: fonts.headingLight,
    fontSize: 26,
    lineHeight: 32,
    textAlign: "center",
  },
  // Room for two lines of each, so the dial stays put as the words change.
  words: { alignItems: "center", gap: 6, minHeight: 84 },
  title: {
    fontFamily: fonts.headingRegular,
    fontSize: 22,
    lineHeight: 28,
    textAlign: "center",
  },
  titleQuiet: { fontSize: 20, lineHeight: 25 },
  detail: { fontSize: 15, lineHeight: 22, maxWidth: 300 },
  chip: {
    flexDirection: "row",
    gap: spacing.sm,
    maxWidth: "100%",
    paddingLeft: 14,
    paddingRight: spacing.sm + spacing.xs,
  },
  chipLabel: {
    flexShrink: 1,
    fontFamily: fonts.bodyMedium,
    fontSize: 14,
    lineHeight: 20,
  },
});
