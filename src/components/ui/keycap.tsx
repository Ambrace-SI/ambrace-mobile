import type { ComponentRef, ReactNode, Ref } from "react";
import {
  Pressable,
  type PressableProps,
  type StyleProp,
  type View,
  type ViewStyle,
} from "react-native";

import { tapHaptic } from "@/theme/motion";
import { type SurfaceLook, surfaceStyle } from "@/theme/surfaces";
import { useTheme } from "@/theme/theme";
import { useTier } from "@/theme/tier";
import { MIN_TOUCH_TARGET, type Radius, radius as radii } from "@/theme/tokens";

export type KeycapProps = Omit<PressableProps, "style" | "children"> & {
  /** Every key has a spoken name; an icon alone says nothing. */
  accessibilityLabel: string;
  children: ReactNode;
  /** The key itself, for moving a screen reader to it. */
  ref?: Ref<ComponentRef<typeof View>>;
  /** The look at rest. */
  look?: SurfaceLook;
  /** The look while held, and while `selected`. */
  pressedLook?: SurfaceLook;
  /** The look when it cannot be pressed. */
  lockedLook?: SurfaceLook;
  /** The chosen one of a set: stays down. */
  selected?: boolean;
  radius?: Radius;
  /** A light tap under the finger on press. */
  haptic?: boolean;
  /** Layout only (size, padding, direction). The look comes from the props above. */
  style?: StyleProp<ViewStyle>;
};

/**
 * A surface that can be pressed. Going down swaps the whole look in one
 * frame; no shadow is ever animated, which keeps old phones smooth.
 */
export function Keycap({
  children,
  look = "raisedSmall",
  pressedLook = "pressed",
  lockedLook = "flat",
  selected = false,
  radius = "key",
  haptic = false,
  disabled,
  onPress,
  style,
  ...rest
}: KeycapProps) {
  const { scheme } = useTheme();
  const tier = useTier();
  const locked = Boolean(disabled);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: locked, selected }}
      disabled={locked}
      {...rest}
      onPress={(event) => {
        if (haptic) tapHaptic();
        onPress?.(event);
      }}
      style={({ pressed }) => [
        base,
        surfaceStyle(
          locked ? lockedLook : pressed || selected ? pressedLook : look,
          scheme,
          tier,
        ),
        { borderRadius: radii[radius] },
        style,
      ]}
    >
      {children}
    </Pressable>
  );
}

const base: ViewStyle = {
  minHeight: MIN_TOUCH_TARGET,
  minWidth: MIN_TOUCH_TARGET,
  alignItems: "center",
  justifyContent: "center",
  borderCurve: "continuous",
};
