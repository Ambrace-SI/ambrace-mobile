import { useEffect, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  StyleSheet,
  View,
} from "react-native";

import type { LiveMoment } from "@/lib/viva/live-state";
import { useTheme } from "@/theme/theme";

/**
 * Who has the floor, drawn with the shapes of the logo.
 *
 * The two arcs are the examiner: they swell while it speaks. The warm point
 * is the student: it breathes while they are being listened to and goes
 * hollow when muted. The quiet ring between them turns while something is
 * being worked out. Only one of the three ever moves, so a glance is enough.
 *
 * It shows state, not loudness, which keeps it calm on a slow phone.
 */
export function VoiceOrb({
  moment,
  size = 168,
}: {
  moment: LiveMoment;
  size?: number;
}) {
  const { colors } = useTheme();
  // One value per moving part. Each transform always reads its own value, so a
  // part that stops returns to rest instead of freezing mid-swell.
  const [swell] = useState(() => new Animated.Value(0));
  const [breathe] = useState(() => new Animated.Value(0));
  const [turn] = useState(() => new Animated.Value(0));
  const [still, setStill] = useState(false);

  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setStill);
    const listener = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      setStill,
    );
    return () => listener.remove();
  }, []);

  const waiting = moment === "connecting" || moment === "reconnecting";
  const working = moment === "thinking" || moment === "concluding";
  const speaking = moment === "speaking";
  const listening = moment === "listening";

  useEffect(() => {
    if (still) return;
    const pulse = (value: Animated.Value, half: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.timing(value, {
            toValue: 1,
            duration: half,
            easing: Easing.inOut(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.timing(value, {
            toValue: 0,
            duration: half,
            easing: Easing.inOut(Easing.quad),
            useNativeDriver: true,
          }),
        ]),
      );
    const [value, running] = speaking
      ? [swell, pulse(swell, 450)]
      : listening
        ? [breathe, pulse(breathe, 900)]
        : working
          ? [
              turn,
              Animated.loop(
                Animated.timing(turn, {
                  toValue: 1,
                  duration: 6000,
                  easing: Easing.linear,
                  useNativeDriver: true,
                }),
              ),
            ]
          : [null, null];
    running?.start();
    return () => {
      running?.stop();
      value?.setValue(0);
    };
  }, [speaking, listening, working, still, swell, breathe, turn]);

  const ring = size * 0.78;
  const inner = size * 0.38;
  const dot = size * 0.1;
  const gap = size * 0.14;

  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.box,
        { width: size, height: size, opacity: waiting ? 0.4 : 1 },
      ]}
    >
      <Animated.View
        style={[
          styles.centre,
          {
            width: ring,
            height: ring,
            borderRadius: ring / 2,
            borderWidth: 2,
            borderColor: colors.foreground,
            transform: [
              {
                scale: swell.interpolate({
                  inputRange: [0, 1],
                  outputRange: [1, 1.07],
                }),
              },
            ],
          },
        ]}
      />
      {/* The ring is opened top and bottom, leaving the logo's two arcs. */}
      <View
        style={[
          styles.gap,
          { width: gap, height: size, backgroundColor: colors.background },
        ]}
      />
      <Animated.View
        style={[
          styles.centre,
          {
            width: inner,
            height: inner,
            borderRadius: inner / 2,
            borderWidth: 1,
            borderStyle: working ? "dashed" : "solid",
            borderColor: colors.mutedForeground,
            transform: [
              {
                rotate: turn.interpolate({
                  inputRange: [0, 1],
                  outputRange: ["0deg", "360deg"],
                }),
              },
            ],
          },
        ]}
      />
      <Animated.View
        style={[
          styles.centre,
          {
            width: dot,
            height: dot,
            borderRadius: dot / 2,
            borderWidth: 2,
            borderColor: colors.ember,
            backgroundColor: moment === "muted" ? "transparent" : colors.ember,
            transform: [
              { translateX: size * 0.115 },
              { translateY: -size * 0.095 },
              {
                scale: breathe.interpolate({
                  inputRange: [0, 1],
                  outputRange: [1, 1.35],
                }),
              },
            ],
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: "center", justifyContent: "center" },
  centre: { position: "absolute" },
  gap: { position: "absolute" },
});
