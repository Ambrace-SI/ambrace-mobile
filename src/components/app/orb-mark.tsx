import { StyleSheet, View } from "react-native";

import { useTheme } from "@/theme/theme";

/**
 * The Ambrace mark, still: two arcs for the examiner, a quiet inner ring, and
 * the warm point for the student. The live viva animates the same shapes.
 */
export function OrbMark({
  size,
  color,
  quiet,
  surface,
}: {
  size: number;
  /** The arcs. */
  color: string;
  /** The inner ring. */
  quiet: string;
  /** What the mark sits on; it opens the ring into two arcs. */
  surface: string;
}) {
  const { colors } = useTheme();
  const ring = size * 0.8;
  const inner = size * 0.38;
  const dot = size * 0.11;
  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={[styles.box, { width: size, height: size }]}
    >
      <View
        style={[
          styles.centre,
          {
            width: ring,
            height: ring,
            borderRadius: ring / 2,
            borderWidth: Math.max(2, size * 0.03),
            borderColor: color,
          },
        ]}
      />
      <View
        style={[
          styles.centre,
          { width: size * 0.15, height: size, backgroundColor: surface },
        ]}
      />
      <View
        style={[
          styles.centre,
          {
            width: inner,
            height: inner,
            borderRadius: inner / 2,
            borderWidth: 1,
            borderColor: quiet,
          },
        ]}
      />
      <View
        style={[
          styles.centre,
          {
            width: dot,
            height: dot,
            borderRadius: dot / 2,
            backgroundColor: colors.ember,
            transform: [
              { translateX: size * 0.115 },
              { translateY: -size * 0.095 },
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
});
