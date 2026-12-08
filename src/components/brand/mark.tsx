import Svg, { Circle, Path } from "react-native-svg";

import { useTheme } from "@/theme/theme";

/**
 * The geometry of the Ambrace mark, shared by the still mark and (later) the
 * animated one, and identical to the web app's logo.
 */
export const MARK = {
  viewBox: "14 14 92 92",
  leftArc: "M53.05 20.61 A40 40 0 0 0 53.05 99.39",
  rightArc: "M66.95 20.61 A40 40 0 0 1 66.95 99.39",
  arcWidth: 4,
  centre: 60,
  ringRadius: 20,
  dot: { x: 72, y: 50, radius: 6 },
} as const;

export type MarkProps = {
  size: number;
  /**
   * Awake: arcs in the text colour and the Ember point. Asleep (nothing
   * chosen yet): both grey.
   */
  awake?: boolean;
  /** Override the arcs, for a mark on Ink whatever the theme. */
  arcColor?: string;
  ringColor?: string;
};

/** The Ambrace mark, still: two arcs for the examiner, the warm point for the student. */
export function Mark({ size, awake = true, arcColor, ringColor }: MarkProps) {
  const { colors } = useTheme();
  const arc = arcColor ?? (awake ? colors.foreground : colors.markIdle);
  return (
    <Svg
      width={size}
      height={size}
      viewBox={MARK.viewBox}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    >
      <Path
        d={MARK.leftArc}
        fill="none"
        stroke={arc}
        strokeWidth={MARK.arcWidth}
        strokeLinecap="round"
      />
      <Path
        d={MARK.rightArc}
        fill="none"
        stroke={arc}
        strokeWidth={MARK.arcWidth}
        strokeLinecap="round"
      />
      <Circle
        cx={MARK.centre}
        cy={MARK.centre}
        r={MARK.ringRadius}
        fill="none"
        stroke={ringColor ?? colors.orbit}
        strokeWidth={1}
      />
      <Circle
        cx={MARK.dot.x}
        cy={MARK.dot.y}
        r={MARK.dot.radius}
        fill={awake ? colors.ember : colors.markIdleDot}
      />
    </Svg>
  );
}
