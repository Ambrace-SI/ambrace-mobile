import Svg, { Path } from "react-native-svg";

import { useTheme } from "@/theme/theme";

import { ICON_PATHS, ICON_VIEW_BOX, type IconName } from "./icon-paths";

export type { IconName };

export type IconProps = {
  name: IconName;
  size?: number;
  /** Defaults to the text colour. */
  color?: string;
};

/**
 * One icon, Material Symbols Rounded. Icons are decoration: the control that
 * holds one carries the name a screen reader says.
 */
export function Icon({ name, size = 24, color }: IconProps) {
  const { colors } = useTheme();
  return (
    <Svg
      width={size}
      height={size}
      viewBox={ICON_VIEW_BOX}
      accessible={false}
      importantForAccessibility="no"
    >
      <Path d={ICON_PATHS[name]} fill={color ?? colors.foreground} />
    </Svg>
  );
}
