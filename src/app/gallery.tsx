import { useRouter } from "expo-router";
import { type ReactNode, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { AnimatedMark } from "@/components/brand/animated-mark";
import { Mark } from "@/components/brand/mark";
import { MarkLoader } from "@/components/brand/mark-loader";
import { Icon, type IconName } from "@/components/ui/icon";
import { IconKey } from "@/components/ui/icon-key";
import { ICON_PATHS } from "@/components/ui/icon-paths";
import { Keycap } from "@/components/ui/keycap";
import { StartKey } from "@/components/ui/start-key";
import { Surface } from "@/components/ui/surface";
import { Text } from "@/components/ui/text";
import { Row, Tray } from "@/components/ui/tray";
import { SURFACE_LOOKS } from "@/theme/surfaces";
import { useTheme } from "@/theme/theme";
import { deviceTier, useTier, useTierStore } from "@/theme/tier";
import { fonts, radius, spacing } from "@/theme/tokens";

const ICON_NAMES = Object.keys(ICON_PATHS) as IconName[];
const DIAL = 232;
const RING = 16;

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
              accessibilityLabel="Examiner language: English"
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
            <Island
              icon="science"
              label="Subject"
              value="Science"
              state="chosen"
            />
            <Island
              icon="auto_stories"
              label="Chapter"
              value="Choose"
              state="next"
            />
            <Island
              icon="adjust"
              label="Topic"
              value="After chapter"
              state="locked"
            />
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

/** The dial as Home will draw it: raised ring, sunken well, raised cap, the mark. */
function Dial({ awake }: { awake: boolean }) {
  return (
    <Surface look="raised" radius="pill" style={styles.dial}>
      <Surface look="sunken" radius="pill" style={styles.well}>
        <Surface look="raisedCap" radius="pill" style={styles.cap}>
          <Mark size={88} awake={awake} />
        </Surface>
      </Surface>
    </Surface>
  );
}

function Well({ icon }: { icon: IconName }) {
  return (
    <Surface look="sunkenSmall" radius="md" style={styles.iconWell}>
      <Icon name={icon} size={21} />
    </Surface>
  );
}

function Island({
  icon,
  label,
  value,
  state,
}: {
  icon: IconName;
  label: string;
  value: string;
  state: "chosen" | "next" | "locked";
}) {
  const { colors } = useTheme();
  const quiet = state !== "chosen";
  return (
    <Keycap
      accessibilityLabel={`${label}: ${value}`}
      look="glass"
      pressedLook="glassLocked"
      lockedLook="glassLocked"
      radius="island"
      disabled={state === "locked"}
      style={styles.island}
    >
      <View style={styles.islandHead}>
        <Icon
          name={icon}
          size={16}
          color={quiet ? colors.mutedForeground : colors.foreground}
        />
        <Text variant="label" tone="muted" style={styles.islandLabel}>
          {label}
        </Text>
      </View>
      <Text
        numberOfLines={2}
        tone={quiet ? "muted" : "default"}
        style={[styles.islandValue, !quiet && styles.islandChosen]}
      >
        {value}
      </Text>
      {state === "next" ? (
        <View style={[styles.nextDot, { backgroundColor: colors.ember }]} />
      ) : null}
    </Keycap>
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
  dial: { width: DIAL, height: DIAL, padding: RING },
  well: { flex: 1, padding: RING },
  cap: { flex: 1, alignItems: "center", justifyContent: "center" },
  dock: { flexDirection: "row", gap: 10, marginBottom: spacing.xs },
  island: {
    flex: 1,
    height: 84,
    padding: 10,
    alignItems: "stretch",
    justifyContent: "space-between",
  },
  islandHead: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  islandLabel: { fontSize: 11, lineHeight: 14 },
  islandValue: { fontSize: 13.5, lineHeight: 17 },
  islandChosen: { fontFamily: fonts.bodySemiBold },
  nextDot: {
    position: "absolute",
    top: 11,
    right: 11,
    width: 8,
    height: 8,
    borderRadius: radius.pill,
  },
  iconWell: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  swatchBox: { alignItems: "center", gap: spacing.xs, width: 96 },
  swatch: { width: 72, height: 56 },
});
