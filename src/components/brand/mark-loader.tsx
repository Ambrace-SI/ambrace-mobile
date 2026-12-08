import { View } from "react-native";

import { AnimatedMark } from "./animated-mark";

/**
 * The one "please wait" sign in the app: the mark, breathing. Use it where a
 * whole screen or panel is waiting; lists show skeleton rows instead.
 */
export function MarkLoader({
  label = "One moment",
  size = 40,
}: {
  /** What a screen reader says while waiting. */
  label?: string;
  size?: number;
}) {
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={label}>
      <AnimatedMark size={size} breathing />
    </View>
  );
}
