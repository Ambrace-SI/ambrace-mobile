/**
 * Ambrace brand colours, the same values as ambrace-webapp/app/globals.css.
 *
 * Paper is for reading; Ink is for presence (sign-in, the live viva). Ember
 * stands for the student and stays rare. Text on Ember is Ink, never white
 * (2.8:1 fails); coral text on Paper uses `emberText`. No gradients, no glows.
 */
export const palette = {
  ink: "#0b0b10",
  paper: "#f4f3ef",
  graphite: "#1c1b25",
  mist: "#ecebf2",
  orbitLight: "#cfcdd8",
  ember: "#ff6b4a",
} as const;

export type ThemeColors = {
  background: string;
  foreground: string;
  card: string;
  muted: string;
  mutedForeground: string;
  border: string;
  primary: string;
  primaryForeground: string;
  ember: string;
  emberForeground: string;
  emberText: string;
  destructive: string;
  success: string;
  warning: string;
  scrim: string;
  /** Hairline between rows inside one surface. */
  rule: string;
  /** The one dark card that carries the main action, in either theme. */
  hero: string;
  heroForeground: string;
  heroMuted: string;
  /** The floating bottom bar: see-through where blur is drawn, near-solid where it is not. */
  bar: string;
  barSolid: string;
  /** Behind the current tab's icon. */
  pill: string;
  /** The page every UI v2 screen sits on; raised and sunken surfaces are cut from it. */
  ground: string;
  /** The quiet inner ring of the mark. */
  orbit: string;
  /** The mark before a chapter is chosen: arcs, then the point. */
  markIdle: string;
  markIdleDot: string;
  /** A dashed outline for an optional action, such as "Join with a code". */
  dashed: string;
  /** The line between rows inside a tray: faint, but there in both themes. */
  hairline: string;
};

export const lightColors: ThemeColors = {
  background: palette.paper,
  foreground: palette.ink,
  card: "#fdfcfa",
  muted: "#e9e7e1",
  mutedForeground: "#55536a",
  border: palette.orbitLight,
  primary: palette.ink,
  primaryForeground: palette.paper,
  ember: palette.ember,
  emberForeground: palette.ink,
  emberText: "#c43d1c",
  destructive: "#c9353a",
  success: "#237a50",
  warning: "#8a5a00",
  scrim: "rgba(11, 11, 16, 0.45)",
  rule: "#e9e7e1",
  hero: palette.ink,
  heroForeground: palette.mist,
  heroMuted: "#a9a7b8",
  bar: "rgba(253, 252, 250, 0.72)",
  barSolid: "rgba(253, 252, 250, 0.96)",
  pill: "rgba(11, 11, 16, 0.1)",
  ground: palette.mist,
  orbit: palette.orbitLight,
  markIdle: "#8e8ca0",
  markIdleDot: "#a5a3b3",
  dashed: "#8e8ca0",
  hairline: "rgba(11, 11, 16, 0.08)",
};

export const darkColors: ThemeColors = {
  background: palette.ink,
  foreground: palette.mist,
  card: palette.graphite,
  muted: "#26252f",
  mutedForeground: "#a9a7b8",
  border: "#34333f",
  primary: palette.mist,
  primaryForeground: palette.ink,
  ember: palette.ember,
  emberForeground: palette.ink,
  emberText: palette.ember,
  destructive: "#ff7a7e",
  success: "#3db37a",
  warning: "#f2b544",
  scrim: "rgba(0, 0, 0, 0.6)",
  rule: "#26252f",
  hero: "#26252f",
  heroForeground: palette.mist,
  heroMuted: "#a9a7b8",
  bar: "rgba(28, 27, 37, 0.72)",
  barSolid: "rgba(28, 27, 37, 0.96)",
  pill: "rgba(236, 235, 242, 0.14)",
  ground: palette.graphite,
  orbit: "#3a3946",
  markIdle: "#6a687c",
  markIdleDot: "#5a586b",
  dashed: "#6a687c",
  hairline: "rgba(236, 235, 242, 0.09)",
};

export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 40 } as const;

export const radius = {
  sm: 8,
  md: 12,
  /** Top-bar keys and small keycaps. */
  key: 16,
  /** Dock islands, rows that stand alone, trays. */
  island: 18,
  lg: 20,
  xl: 28,
  pill: 999,
} as const;

export type Radius = keyof typeof radius;

/** Smallest comfortable touch target, in points. */
export const MIN_TOUCH_TARGET = 48;

export const fonts = {
  heading: "Sora_600SemiBold",
  /** Greetings and screen titles in UI v2: light, so size carries the weight. */
  headingLight: "Sora_300Light",
  headingRegular: "Sora_400Regular",
  body: "Inter_400Regular",
  bodyMedium: "Inter_500Medium",
  bodySemiBold: "Inter_600SemiBold",
} as const;
