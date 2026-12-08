import { KEY_INK_FOREGROUND } from "./surfaces";
import { darkColors, lightColors, type ThemeColors } from "./tokens";

/** WCAG relative luminance of a `#rrggbb` colour. */
function luminance(hex: string): number {
  const channels = [1, 3, 5].map((start) => {
    const value = parseInt(hex.slice(start, start + 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

/**
 * The darkest and lightest solid fills text can sit on in UI v2 (the ends of
 * the raised gradient and the sunken wells), per theme.
 */
const V2_SURFACES = {
  light: ["#ecebf2", "#f7f6fb", "#e1e0e7", "#e6e5ec"],
  dark: ["#1c1b25", "#2a2935", "#1e1d27", "#17161f"],
};

describe.each([
  ["light", lightColors, V2_SURFACES.light],
  ["dark", darkColors, V2_SURFACES.dark],
] as [string, ThemeColors, string[]][])("%s theme", (_name, colors, fills) => {
  it.each(fills)("text reads at 4.5:1 or better on %s", (fill) => {
    expect(contrast(colors.foreground, fill)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(colors.mutedForeground, fill)).toBeGreaterThanOrEqual(4.5);
  });

  it("keeps Ink, never white, on Ember", () => {
    expect(
      contrast(colors.emberForeground, colors.ember),
    ).toBeGreaterThanOrEqual(4.5);
  });
});

it("the Start key label reads on the lightest part of the key", () => {
  expect(contrast(KEY_INK_FOREGROUND, "#2c2b34")).toBeGreaterThanOrEqual(4.5);
});
