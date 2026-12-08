import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import Svg, { Circle, Path } from "react-native-svg";

import { curve, duration } from "@/theme/motion";
import { useTheme } from "@/theme/theme";

import { MARK } from "./mark";

/** How far each arc opens before it settles, in degrees. */
const ARC_OPEN = 9;
/** How far round its orbit the point travels to reach its place. */
const DOT_TRAVEL = -300;
/** A breath: the point grows a little and softens. */
const BREATH_SCALE = 0.18;
const BREATH_FADE = 0.18;

const VIEW_SIZE = 92;
const VIEW_ORIGIN = 14;

export type AnimatedMarkProps = {
  size: number;
  /** Play the greeting once on mount: arcs open and settle, the point arrives. */
  greet?: boolean;
  /** Keep the point breathing, to say "still working". */
  breathing?: boolean;
  arcColor?: string;
  ringColor?: string;
};

/**
 * The Ambrace mark in motion, the same movement as the web app's logo. Each
 * moving part is its own view, so only transform and opacity change and the
 * motion runs off the JavaScript thread: a busy app cannot make it stutter.
 *
 * With "remove animations" on, the mark stays still.
 */
export function AnimatedMark({
  size,
  greet = false,
  breathing = false,
  arcColor,
  ringColor,
}: AnimatedMarkProps) {
  const { colors } = useTheme();
  const still = useReducedMotion();
  const greeting = greet && !still;

  const arcs = useSharedValue(greeting ? ARC_OPEN : 0);
  const orbit = useSharedValue(greeting ? DOT_TRAVEL : 0);
  const breath = useSharedValue(0);

  useEffect(() => {
    if (!greeting) return;
    arcs.set(
      withTiming(0, {
        duration: duration.markArcs,
        easing: Easing.bezier(...curve.greet),
      }),
    );
    orbit.set(
      withDelay(
        duration.markDotDelay,
        withTiming(0, {
          duration: duration.markDot,
          easing: Easing.bezier(...curve.arrive),
        }),
      ),
    );
  }, [greeting, arcs, orbit]);

  useEffect(() => {
    if (!breathing || still) return;
    // Breathing waits for the point to arrive.
    const wait = greeting ? duration.markDotDelay + duration.markDot : 0;
    breath.set(
      withDelay(
        wait,
        withRepeat(
          withTiming(1, {
            duration: duration.breathe / 2,
            easing: Easing.inOut(Easing.sin),
          }),
          -1,
          true,
        ),
      ),
    );
    return () => {
      cancelAnimation(breath);
      breath.set(0);
    };
  }, [breathing, still, greeting, breath]);

  const leftStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${-arcs.get()}deg` }],
  }));
  const rightStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${arcs.get()}deg` }],
  }));
  const orbitStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${orbit.get()}deg` }],
  }));
  const dotStyle = useAnimatedStyle(() => ({
    opacity: 1 - BREATH_FADE * breath.get(),
    transform: [{ scale: 1 + BREATH_SCALE * breath.get() }],
  }));

  const arc = arcColor ?? colors.foreground;
  const unit = size / VIEW_SIZE;
  const dot = MARK.dot.radius * 2 * unit;

  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={{ width: size, height: size }}
    >
      <Layer size={size}>
        <Circle
          cx={MARK.centre}
          cy={MARK.centre}
          r={MARK.ringRadius}
          fill="none"
          stroke={ringColor ?? colors.orbit}
          strokeWidth={1}
        />
      </Layer>
      <Animated.View style={[StyleSheet.absoluteFill, leftStyle]}>
        <Layer size={size}>
          <Arc d={MARK.leftArc} color={arc} />
        </Layer>
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, rightStyle]}>
        <Layer size={size}>
          <Arc d={MARK.rightArc} color={arc} />
        </Layer>
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, orbitStyle]}>
        <Animated.View
          style={[
            styles.dot,
            {
              left: (MARK.dot.x - MARK.dot.radius - VIEW_ORIGIN) * unit,
              top: (MARK.dot.y - MARK.dot.radius - VIEW_ORIGIN) * unit,
              width: dot,
              height: dot,
              borderRadius: dot / 2,
              backgroundColor: colors.ember,
            },
            dotStyle,
          ]}
        />
      </Animated.View>
    </View>
  );
}

function Layer({
  size,
  children,
}: {
  size: number;
  children: React.ReactNode;
}) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox={MARK.viewBox}
      style={StyleSheet.absoluteFill}
    >
      {children}
    </Svg>
  );
}

function Arc({ d, color }: { d: string; color: string }) {
  return (
    <Path
      d={d}
      fill="none"
      stroke={color}
      strokeWidth={MARK.arcWidth}
      strokeLinecap="round"
    />
  );
}

const styles = StyleSheet.create({ dot: { position: "absolute" } });
