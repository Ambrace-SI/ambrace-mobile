/**
 * Ambrace brand colours, the same values as ambrace-webapp/app/globals.css.
 *
 * Paper is for reading; Ink is for presence (sign-in, the live viva). Ember
 * stands for the student and stays rare. Text on Ember is Ink, never white.
 * No gradients and no glows.
 */
export const colors = {
  ink: "#0b0b10",
  paper: "#f4f3ef",
  ember: "#ff6b4a",
  mutedOnPaper: "#55536a",
  mutedOnInk: "#a9a7b8",
  borderOnInk: "#2a2a35",
} as const;

export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 40 } as const;

/** Smallest comfortable touch target, in points. */
export const MIN_TOUCH_TARGET = 48;
