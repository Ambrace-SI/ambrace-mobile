import * as Haptics from "expo-haptics";

/**
 * Named timings and curves, so every screen moves the same way. Values for
 * the mark come from the web app's logo animation, shortened for a phone.
 */
export const duration = {
  /** A key going down or coming back. */
  press: 120,
  fade: 250,
  /** The launch mark handing over to the first screen. */
  handOff: 450,
  markArcs: 700,
  markDot: 900,
  markDotDelay: 100,
  /** One full breath of the waiting mark. */
  breathe: 3600,
} as const;

/** Cubic bezier control points: x1, y1, x2, y2. */
export const curve = {
  /** Arcs opening and settling. */
  greet: [0.16, 1, 0.3, 1],
  /** The point travelling round its orbit. */
  arrive: [0.45, 0, 0.15, 1],
} as const;

/** How far the Start key travels when held, in points. */
export const KEY_TRAVEL = 3;

/** A light tap under the finger. Phones with touch feedback off stay silent. */
export function tapHaptic(): void {
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}
