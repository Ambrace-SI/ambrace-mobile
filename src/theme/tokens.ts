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
};

export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 40 } as const;

export const radius = { sm: 8, md: 12, lg: 20, xl: 28, pill: 999 } as const;

/** Smallest comfortable touch target, in points. */
export const MIN_TOUCH_TARGET = 48;

export const fonts = {
  heading: "Sora_600SemiBold",
  body: "Inter_400Regular",
  bodyMedium: "Inter_500Medium",
  bodySemiBold: "Inter_600SemiBold",
} as const;
