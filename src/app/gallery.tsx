import { useRouter } from "expo-router";
import { type ReactNode, useEffect, useState } from "react";
import { BackHandler, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import OnboardingScreen from "@/app/(app)/onboarding";
import SignInScreen from "@/app/(auth)/index";
import ResetPasswordScreen from "@/app/(auth)/reset-password";
import SignUpScreen from "@/app/(auth)/sign-up";
import { CrashScreen } from "@/components/app/crash-screen";
import { AnimatedMark } from "@/components/brand/animated-mark";
import { MarkLoader } from "@/components/brand/mark-loader";
import { Button } from "@/components/ui/button";
import { ChoiceChips } from "@/components/ui/chips";
import { Notice } from "@/components/ui/feedback";
import { PasswordField, TextField } from "@/components/ui/fields";
import { Icon, type IconName } from "@/components/ui/icon";
import { IconKey } from "@/components/ui/icon-key";
import { ICON_PATHS } from "@/components/ui/icon-paths";
import { Keycap } from "@/components/ui/keycap";
import { StartKey } from "@/components/ui/start-key";
import { Surface } from "@/components/ui/surface";
import { Text } from "@/components/ui/text";
import { Row, Tray } from "@/components/ui/tray";
import { Dial } from "@/features/home/dial";
import { captureError } from "@/lib/analytics/posthog";
import { homeView } from "@/features/home/home-view";
import { Island } from "@/features/home/selection-dock";
import { SURFACE_LOOKS } from "@/theme/surfaces";
import { useTheme } from "@/theme/theme";
import { deviceTier, useTier, useTierStore } from "@/theme/tier";
import { fonts, spacing } from "@/theme/tokens";

/** The dock part-way through: a subject chosen, the chapter next. */
const DOCK_KEYS = homeView({
  subject: { id: "science", name: "Science" },
  chapter: null,
  topics: [],
}).keys;
const ICON_NAMES = Object.keys(ICON_PATHS) as IconName[];

/** Whole screens a signed-in tester cannot otherwise reach. Back returns here. */
const SCREENS = {
  "Sign in": () => <SignInScreen />,
  "Sign up": () => <SignUpScreen />,
  "Reset password": () => <ResetPasswordScreen />,
  Onboarding: () => <OnboardingScreen />,
  Crash: () => (
    <CrashScreen error={new Error("Example")} retry={async () => {}} />
  ),
};
type ScreenName = keyof typeof SCREENS;
const SCREEN_NAMES = Object.keys(SCREENS) as ScreenName[];
/**
 * Made-up personal details in a test error, so its PostHog report shows them
 * removed (AMBRACE-115). Nothing here belongs to a real person.
 */
const TEST_ERROR_TEXT =
  "for test.student@example.test, +91 98765 43210, https://api.test/join?name=Asha";

/** Thrown at the top level, outside any screen: PostHog's own handler reports it. */
function crashTheApp() {
  setTimeout(() => {
    throw new Error(`Test crash ${TEST_ERROR_TEXT}`);
  }, 0);
}

const CLASSES = [5, 6, 7, 8].map((level) => ({
  value: level,
  label: String(level),
}));

/**
 * Every look and primitive of UI v2 on one screen, for the test app only.
 * A new screen is built from what is here; if something is missing, it is
 * added here first. Open with the link `ambrace-dev://gallery`.
 */
export default function Gallery() {
  const router = useRouter();
  const { colors, scheme, setPreference } = useTheme();
  const tier = useTier();
  const force = useTierStore((state) => state.force);
  // A new key remounts the mark, which plays its greeting again.
  const [greeting, setGreeting] = useState(0);
  const [screen, setScreen] = useState<ScreenName | null>(null);
  const [typed, setTyped] = useState("Asha");
  const [level, setLevel] = useState<number | null>(6);

  useEffect(() => {
    if (!screen) return;
    const subscription = BackHandler.addEventListener(
      "hardwareBackPress",
      () => {
        setScreen(null);
        return true;
      },
    );
    return () => subscription.remove();
  }, [screen]);

  if (screen) return SCREENS[screen]();

  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: colors.ground }]}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.bar}>
          <IconKey
            icon="arrow_back"
            accessibilityLabel="Back"
            onPress={() =>
              router.canGoBack() ? router.back() : router.replace("/")
            }
          />
          <Text style={styles.title}>Gallery</Text>
        </View>

        <View style={styles.wrap}>
          <Toggle
            label="Light"
            on={scheme === "light"}
            onPress={() => setPreference("light")}
          />
          <Toggle
            label="Dark"
            on={scheme === "dark"}
            onPress={() => setPreference("dark")}
          />
          <Toggle
            label="Full"
            on={tier === "full"}
            onPress={() => force("full")}
          />
          <Toggle
            label="Lite"
            on={tier === "lite"}
            onPress={() => force("lite")}
          />
        </View>
        <Text variant="small" tone="muted">
          This phone is {deviceTier} by itself.
        </Text>

        <Section title="First-run screens (Back returns here)">
          <View style={styles.wrap}>
            {SCREEN_NAMES.map((name) => (
              <Toggle
                key={name}
                label={name}
                on={false}
                onPress={() => setScreen(name)}
              />
            ))}
          </View>
        </Section>

        <Section title="Crash reporting test (sends to PostHog)">
          <Text variant="small" tone="muted">
            Each sends a made-up email, phone and address; the report must show
            them removed. Crash closes the app: open it again to send.
          </Text>
          <View style={styles.wrap}>
            <Button
              label="Send a test error"
              variant="secondary"
              compact
              onPress={() =>
                captureError(new Error(`Test error ${TEST_ERROR_TEXT}`), {
                  handled_by: "gallery",
                })
              }
            />
            <Button
              label="Crash the app"
              variant="danger"
              compact
              onPress={crashTheApp}
            />
          </View>
        </Section>

        <Section title="Forms">
          <TextField label="Name" value={typed} onChangeText={setTyped} />
          <TextField
            label="School"
            optional
            value=""
            placeholder="Empty, with an error"
            error="Enter your school."
          />
          <PasswordField label="Password" value="secret-example" />
          <ChoiceChips
            legend="Class"
            options={CLASSES}
            value={level}
            onChange={setLevel}
          />
          <Notice>A note about this screen.</Notice>
          <Notice
            tone="danger"
            action={{ label: "Try again", onPress: () => {} }}
          >
            Something could not be saved.
          </Notice>
          <Button label="Main action" />
          <Button variant="secondary" label="Second action" />
          <Button variant="ghost" label="Quiet action" />
        </Section>

        <Section title="Dial">
          <View style={styles.dials}>
            <Dial awake />
            <Dial awake={false} />
          </View>
        </Section>

        <Section title="Mark in motion">
          <View style={styles.motion}>
            <AnimatedMark key={greeting} size={120} greet breathing />
            <MarkLoader label="Example loader" />
          </View>
          <Toggle
            label="Play the greeting again"
            on={false}
            onPress={() => setGreeting((count) => count + 1)}
          />
        </Section>

        <Section title="Top bar keys">
          <View style={styles.spread}>
            <IconKey icon="menu" accessibilityLabel="Open menu" />
            <Keycap
              accessibilityLabel="Ambrace speaks: English"
              style={styles.language}
            >
              <Icon name="translate" size={20} />
              <Text style={styles.keyLabel}>English</Text>
              <Icon
                name="expand_more"
                size={18}
                color={colors.mutedForeground}
              />
            </Keycap>
          </View>
        </Section>

        <Section title="Dock">
          <View style={styles.dock}>
            {DOCK_KEYS.map((key) => (
              <Island key={key.step} dockKey={key} />
            ))}
          </View>
          <StartKey accessibilityLabel="Start viva" />
          <StartKey accessibilityLabel="Start, pick a chapter first" disabled />
        </Section>

        <Section title="Keycap states">
          <View style={styles.wrap}>
            <Toggle label="Rest" on={false} />
            <Toggle label="Chosen" on />
            <Keycap accessibilityLabel="Locked" disabled style={styles.toggle}>
              <Text style={styles.keyLabel} tone="muted">
                Locked
              </Text>
            </Keycap>
          </View>
        </Section>

        <Section title="Tray and rows">
          <Tray>
            <Row
              title="Force and Pressure"
              subtitle="Science · 21 Nov"
              leading={<Well icon="science" />}
              trailing={
                <Icon
                  name="chevron_right"
                  size={20}
                  color={colors.mutedForeground}
                />
              }
              onPress={() => {}}
            />
            <Row
              title="Rational Numbers"
              subtitle="Mathematics · 18 Nov"
              leading={<Well icon="calculate" />}
              trailing={
                <IconKey
                  icon="more_vert"
                  size={48}
                  look="sunkenSmall"
                  accessibilityLabel="More for Rational Numbers"
                />
              }
              onPress={() => {}}
            />
            <Row title="A row that is only content" />
          </Tray>
        </Section>

        <Section title="Looks">
          <View style={styles.wrap}>
            {SURFACE_LOOKS.map((look) => (
              <View key={look} style={styles.swatchBox}>
                <Surface look={look} style={styles.swatch} />
                <Text variant="small" tone="muted">
                  {look}
                </Text>
              </View>
            ))}
          </View>
        </Section>

        <Section title="Icons">
          <View style={styles.wrap}>
            {ICON_NAMES.map((name) => (
              <Icon key={name} name={name} />
            ))}
          </View>
        </Section>
      </ScrollView>
    </SafeAreaView>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text variant="label" tone="muted">
        {title}
      </Text>
      {children}
    </View>
  );
}

function Toggle({
  label,
  on,
  onPress,
}: {
  label: string;
  on: boolean;
  onPress?: () => void;
}) {
  return (
    <Keycap
      accessibilityLabel={label}
      selected={on}
      onPress={onPress}
      style={styles.toggle}
    >
      <Text style={styles.keyLabel}>{label}</Text>
    </Keycap>
  );
}

function Well({ icon }: { icon: IconName }) {
  return (
    <Surface look="sunkenSmall" radius="md" style={styles.iconWell}>
      <Icon name={icon} size={21} />
    </Surface>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xl },
  bar: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  title: { fontFamily: fonts.headingLight, fontSize: 26, lineHeight: 32 },
  section: { gap: spacing.md - spacing.xs, marginTop: spacing.sm },
  wrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.md - spacing.xs,
  },
  spread: { flexDirection: "row", justifyContent: "space-between" },
  toggle: { paddingHorizontal: spacing.md, height: 48 },
  keyLabel: { fontFamily: fonts.bodySemiBold, fontSize: 14, lineHeight: 20 },
  language: {
    flexDirection: "row",
    gap: spacing.xs + 2,
    height: 50,
    paddingLeft: 14,
    paddingRight: 12,
  },
  motion: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-evenly",
  },
  dials: { alignItems: "center", gap: spacing.lg, paddingVertical: spacing.md },
  dock: { flexDirection: "row", gap: 10, marginBottom: spacing.xs },
  iconWell: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  swatchBox: { alignItems: "center", gap: spacing.xs, width: 96 },
  swatch: { width: 72, height: 56 },
});
