import { View, type ViewProps } from "react-native";

import { type SurfaceLook, surfaceStyle } from "@/theme/surfaces";
import { useTheme } from "@/theme/theme";
import { useTier } from "@/theme/tier";
import { type Radius, radius as radii } from "@/theme/tokens";

export type SurfaceProps = ViewProps & {
  look: SurfaceLook;
  radius?: Radius;
};

/** The style of one look for the current theme and phone. */
export function useSurfaceStyle(look: SurfaceLook) {
  const { scheme } = useTheme();
  return surfaceStyle(look, scheme, useTier());
}

/**
 * A view with one of the named looks. Every raised, sunken or glass shape in
 * the app is a `Surface` (or a `Keycap`, when it can be pressed).
 */
export function Surface({
  look,
  radius = "island",
  style,
  ...rest
}: SurfaceProps) {
  const lookStyle = useSurfaceStyle(look);
  return (
    <View
      {...rest}
      style={[
        lookStyle,
        { borderRadius: radii[radius], borderCurve: "continuous" },
        style,
      ]}
    />
  );
}
