import { useEffect, useState } from "react";
import { StyleSheet } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

import { leaveDelay, useLaunch } from "@/lib/launch/launch";
import { duration } from "@/theme/motion";
import { darkColors, palette } from "@/theme/tokens";

import { AnimatedMark } from "./animated-mark";

/** The mark is drawn at the size the native splash shows it, so the two line up. */
export const LAUNCH_MARK_SIZE = 120;

/**
 * What a student sees while the app opens: Ink, and the mark greeting them.
 * It sits above the first screen and fades away once that screen is ready,
 * so there is no flash of an empty page and no spinner.
 *
 * It carries on from the native splash (same colour, same mark, same place)
 * and tells the caller when it has been drawn, so the splash can leave.
 */
export function LaunchScreen({
  ready,
  onShown,
}: {
  /** The first screen is loaded and can be revealed. */
  ready: boolean;
  /** Called once this screen is on the glass. */
  onShown: () => void;
}) {
  const done = useLaunch((state) => state.done);
  const finish = useLaunch((state) => state.finish);
  const [shownAt] = useState(() => Date.now());
  const opacity = useSharedValue(1);

  useEffect(() => {
    if (!ready || done) return;
    let gone: ReturnType<typeof setTimeout> | undefined;
    const leave = setTimeout(
      () => {
        opacity.set(withTiming(0, { duration: duration.fade }));
        gone = setTimeout(finish, duration.fade);
      },
      leaveDelay(shownAt, Date.now()),
    );
    return () => {
      clearTimeout(leave);
      clearTimeout(gone);
    };
  }, [ready, done, shownAt, opacity, finish]);

  const fade = useAnimatedStyle(() => ({ opacity: opacity.get() }));

  if (done) return null;

  return (
    <Animated.View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="Ambrace is opening"
      onLayout={onShown}
      style={[styles.cover, fade]}
    >
      <AnimatedMark
        size={LAUNCH_MARK_SIZE}
        greet
        breathing
        arcColor={darkColors.foreground}
        ringColor={darkColors.orbit}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  cover: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: palette.ink,
  },
});
