import type { ViewStyle } from "react-native";

import type { Tier } from "./tier";

/**
 * The named looks a surface can have. Values are copied from the chosen
 * design ("V2 Dial with glass dock", light and dark frames). The light always
 * comes from the top left.
 *
 * Screens never write a shadow, gradient or edge themselves: they pick a look
 * through `Surface` or `Keycap`. This file is the only place the looks, and
 * the difference between the two tiers, are written down.
 */
export type SurfaceLook =
  /** Large raised shape: the dial's outer ring. */
  | "raised"
  /** The dial's centre cap. */
  | "raisedCap"
  /** Keys, chips, list trays, standalone rows. */
  | "raisedSmall"
  /** A raised key while held down, or the chosen one of a set. */
  | "pressed"
  /** Cut into the page: the dial well. */
  | "sunken"
  /** Small wells: icon wells, fields, the profile row. */
  | "sunkenSmall"
  /** A key that cannot be pressed yet. */
  | "flat"
  /** Glass island: Subject, Chapter, Topic. */
  | "glass"
  | "glassLocked"
  /** The Start key, and nothing else. */
  | "keyInk"
  | "keyInkPressed"
  /** The Start key before a chapter is chosen. */
  | "keyOff"
  /** A floating panel: menus and the sidebar. */
  | "panel";

export type Scheme = "light" | "dark";

type Recipe = {
  /** Solid colour, drawn under the gradient and used alone on `lite`. */
  fill: string;
  gradient?: string;
  edge?: string;
  /** CSS box-shadow list, `full` tier only. */
  shadow?: string;
  /** `lite` tier: the system's drop shadow, and a thin top edge standing in for light or shade. */
  elevation?: number;
  liteEdge?: string;
};

const LIGHT: Record<SurfaceLook, Recipe> = {
  raised: {
    fill: "#ecebf1",
    gradient: "linear-gradient(145deg, #f7f6fb, #e1e0e7)",
    edge: "rgba(255,255,255,0.7)",
    shadow:
      "-10px -10px 24px rgba(255,255,255,0.9), 12px 14px 28px rgba(11,11,16,0.16)",
    elevation: 8,
    liteEdge: "rgba(255,255,255,0.9)",
  },
  raisedCap: {
    fill: "#f0eff5",
    gradient: "linear-gradient(145deg, #f9f8fc, #e7e6ed)",
    shadow:
      "-4px -4px 10px rgba(255,255,255,0.85), 5px 6px 12px rgba(11,11,16,0.14)",
    elevation: 4,
    liteEdge: "rgba(255,255,255,0.9)",
  },
  raisedSmall: {
    fill: "#edecf2",
    gradient: "linear-gradient(145deg, #f7f6fb, #e4e3ea)",
    edge: "rgba(255,255,255,0.7)",
    shadow:
      "-3px -3px 8px rgba(255,255,255,0.85), 3px 4px 8px rgba(11,11,16,0.14)",
    elevation: 3,
    liteEdge: "rgba(255,255,255,0.9)",
  },
  pressed: {
    fill: "#e4e3ea",
    edge: "rgba(11,11,16,0.06)",
    shadow:
      "inset 3px 3px 7px rgba(11,11,16,0.15), inset -3px -3px 7px rgba(255,255,255,0.85)",
    liteEdge: "rgba(11,11,16,0.16)",
  },
  sunken: {
    fill: "#e6e5ec",
    shadow:
      "inset 5px 5px 12px rgba(11,11,16,0.14), inset -5px -5px 12px rgba(255,255,255,0.9)",
    liteEdge: "rgba(11,11,16,0.14)",
  },
  sunkenSmall: {
    fill: "#e9e8ef",
    shadow:
      "inset 2px 2px 5px rgba(11,11,16,0.12), inset -2px -2px 5px rgba(255,255,255,0.9)",
    liteEdge: "rgba(11,11,16,0.12)",
  },
  flat: { fill: "#e6e5ec", edge: "rgba(11,11,16,0.05)" },
  glass: {
    fill: "rgba(255,255,255,0.62)",
    gradient:
      "linear-gradient(180deg, rgba(255,255,255,0.8), rgba(255,255,255,0.45))",
    edge: "rgba(255,255,255,0.95)",
    shadow:
      "inset 0 -1px 0 rgba(11,11,16,0.05), 0 2px 4px rgba(11,11,16,0.05), 0 12px 26px rgba(11,11,16,0.12)",
  },
  glassLocked: {
    fill: "rgba(255,255,255,0.3)",
    edge: "rgba(255,255,255,0.7)",
    shadow: "0 6px 14px rgba(11,11,16,0.05)",
  },
  keyInk: {
    fill: "#16151c",
    gradient:
      "linear-gradient(180deg, rgb(44,43,52) 0%, rgb(22,21,28) 52%, rgb(11,11,16) 100%)",
    edge: "rgba(255,255,255,0.12)",
    shadow:
      "inset 0 1px 0 rgba(255,255,255,0.26), inset 0 -2px 0 rgba(0,0,0,0.5), 0 4px 0 rgb(0,0,0), 0 9px 16px rgba(11,11,16,0.28)",
    elevation: 6,
  },
  keyInkPressed: {
    fill: "#16151c",
    gradient:
      "linear-gradient(180deg, rgb(44,43,52) 0%, rgb(22,21,28) 52%, rgb(11,11,16) 100%)",
    edge: "rgba(255,255,255,0.12)",
    shadow:
      "inset 0 1px 0 rgba(255,255,255,0.2), 0 1px 0 rgb(0,0,0), 0 3px 6px rgba(11,11,16,0.2)",
    elevation: 1,
  },
  keyOff: {
    fill: "#e8e7ed",
    gradient: "linear-gradient(180deg, #edecf2, #e2e1e8)",
    edge: "rgba(11,11,16,0.08)",
    shadow:
      "inset 0 1px 0 rgba(255,255,255,0.8), 0 3px 0 #c9c8d2, 0 6px 10px rgba(11,11,16,0.1)",
    elevation: 1,
  },
  panel: {
    fill: "#ecebf2",
    edge: "rgba(255,255,255,0.8)",
    shadow:
      "-6px -6px 16px rgba(255,255,255,0.7), 10px 14px 32px rgba(11,11,16,0.22)",
    elevation: 12,
  },
};

const DARK: Record<SurfaceLook, Recipe> = {
  raised: {
    fill: "#24232e",
    gradient: "linear-gradient(145deg, #2a2935, #1e1d27)",
    edge: "rgba(255,255,255,0.056)",
    shadow:
      "-10px -10px 24px rgba(255,255,255,0.07), 12px 14px 28px rgba(0,0,0,0.58)",
    elevation: 8,
    liteEdge: "rgba(255,255,255,0.12)",
  },
  raisedCap: {
    fill: "#262530",
    gradient: "linear-gradient(145deg, #2c2b37, #201f29)",
    shadow:
      "-4px -4px 10px rgba(255,255,255,0.068), 5px 6px 12px rgba(0,0,0,0.5)",
    elevation: 4,
    liteEdge: "rgba(255,255,255,0.12)",
  },
  raisedSmall: {
    fill: "#24232e",
    gradient: "linear-gradient(145deg, #2a2935, #1e1d27)",
    edge: "rgba(255,255,255,0.056)",
    shadow:
      "-3px -3px 8px rgba(255,255,255,0.068), 3px 4px 8px rgba(0,0,0,0.5)",
    elevation: 3,
    liteEdge: "rgba(255,255,255,0.12)",
  },
  pressed: {
    fill: "#1e1d27",
    edge: "rgba(0,0,0,0.22)",
    shadow:
      "inset 3px 3px 7px rgba(0,0,0,0.54), inset -3px -3px 7px rgba(255,255,255,0.068)",
    liteEdge: "rgba(0,0,0,0.6)",
  },
  sunken: {
    fill: "#17161f",
    shadow:
      "inset 5px 5px 12px rgba(0,0,0,0.5), inset -5px -5px 12px rgba(255,255,255,0.07)",
    liteEdge: "rgba(0,0,0,0.6)",
  },
  sunkenSmall: {
    fill: "#191821",
    shadow:
      "inset 2px 2px 5px rgba(0,0,0,0.43), inset -2px -2px 5px rgba(255,255,255,0.07)",
    liteEdge: "rgba(0,0,0,0.5)",
  },
  flat: { fill: "#17161f", edge: "rgba(0,0,0,0.18)" },
  glass: {
    fill: "rgba(236,235,242,0.1)",
    gradient:
      "linear-gradient(180deg, rgba(236,235,242,0.16), rgba(236,235,242,0.05))",
    edge: "rgba(236,235,242,0.18)",
    shadow: "0 12px 26px rgba(0,0,0,0.55)",
  },
  glassLocked: {
    fill: "rgba(236,235,242,0.04)",
    edge: "rgba(236,235,242,0.1)",
    shadow: "0 6px 14px rgba(0,0,0,0.35)",
  },
  keyInk: {
    ...LIGHT.keyInk,
    shadow:
      "inset 0 1px 0 rgba(255,255,255,0.26), inset 0 -2px 0 rgba(0,0,0,0.5), 0 4px 0 rgb(0,0,0), 0 9px 16px rgba(0,0,0,0.75)",
  },
  keyInkPressed: {
    ...LIGHT.keyInkPressed,
    shadow:
      "inset 0 1px 0 rgba(255,255,255,0.2), 0 1px 0 rgb(0,0,0), 0 3px 6px rgba(0,0,0,0.72)",
  },
  keyOff: {
    fill: "#22212b",
    gradient: "linear-gradient(180deg, #262530, #1e1d27)",
    edge: "rgba(0,0,0,0.29)",
    shadow:
      "inset 0 1px 0 rgba(255,255,255,0.064), 0 3px 0 #0e0d13, 0 6px 10px rgba(0,0,0,0.36)",
    elevation: 1,
    liteEdge: "rgba(255,255,255,0.1)",
  },
  panel: {
    fill: "#1c1b25",
    edge: "rgba(255,255,255,0.056)",
    shadow:
      "-6px -6px 16px rgba(255,255,255,0.056), 10px 14px 32px rgba(0,0,0,0.75)",
    elevation: 12,
  },
};

const RECIPES: Record<Scheme, Record<SurfaceLook, Recipe>> = {
  light: LIGHT,
  dark: DARK,
};

type Draft = { -readonly [Key in keyof ViewStyle]: ViewStyle[Key] };

function build(recipe: Recipe, tier: Tier): ViewStyle {
  const base: Draft = { backgroundColor: recipe.fill };
  if (recipe.gradient) base.experimental_backgroundImage = recipe.gradient;

  if (tier === "full") {
    if (recipe.edge) {
      base.borderWidth = 1;
      base.borderColor = recipe.edge;
    }
    if (recipe.shadow) base.boxShadow = recipe.shadow;
    return base;
  }

  // lite: no boxShadow anywhere. A see-through fill would show the system's
  // drop shadow through itself, so glass gets none.
  if (recipe.elevation) base.elevation = recipe.elevation;
  const edge = recipe.edge ?? recipe.liteEdge;
  if (edge) {
    base.borderWidth = 1;
    base.borderColor = edge;
  }
  if (recipe.liteEdge) base.borderTopColor = recipe.liteEdge;
  return base;
}

const cache = new Map<string, ViewStyle>();

/** The style for one look. The same object is returned every time, so it is cheap to pass around. */
export function surfaceStyle(
  look: SurfaceLook,
  scheme: Scheme,
  tier: Tier,
): ViewStyle {
  const key = `${look}/${scheme}/${tier}`;
  let style = cache.get(key);
  if (!style) {
    style = Object.freeze(build(RECIPES[scheme][look], tier));
    cache.set(key, style);
  }
  return style;
}

export const SURFACE_LOOKS = Object.keys(LIGHT) as SurfaceLook[];

/** Text and icons on the Start key: the same in both themes. */
export const KEY_INK_FOREGROUND = "#f4f3ef";
/** The soft light across the top half of the Start key. */
export const KEY_GLOSS = {
  on: "linear-gradient(180deg, rgba(255,255,255,0.12), rgba(255,255,255,0))",
  offLight:
    "linear-gradient(180deg, rgba(255,255,255,0.5), rgba(255,255,255,0))",
  offDark:
    "linear-gradient(180deg, rgba(255,255,255,0.04), rgba(255,255,255,0))",
} as const;
