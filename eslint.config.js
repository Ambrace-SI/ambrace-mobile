const { defineConfig } = require("eslint/config");
const expoConfig = require("eslint-config-expo/flat");

/**
 * UI v2 keeps one look by keeping colours, shadows and gradients in
 * `src/theme` only. Everything else picks a token or a named surface look.
 */
const ONE_LOOK = [
  {
    selector: "Literal[value=/^(#[0-9a-fA-F]{3,8}|rgba?\\(.*\\))$/]",
    message:
      "Colours live in src/theme. Use a token from useTheme() or a Surface look.",
  },
  {
    selector:
      "Property[key.name=/^(boxShadow|elevation|backgroundImage|shadowColor|shadowOffset|shadowOpacity|shadowRadius)$/]",
    message:
      "Shadows and gradients live in src/theme/surfaces.ts. Use <Surface look> or <Keycap>.",
  },
];

module.exports = defineConfig([
  expoConfig,
  { ignores: ["dist/*", "coverage/*", "android/*", "ios/*", ".expo/*"] },
  {
    // The files built for UI v2. Older screens join this list as their
    // phase rebuilds them, until it can simply say "src/**".
    files: [
      "src/features/**/*.{ts,tsx}",
      "src/components/brand/**/*.{ts,tsx}",
      "src/components/ui/{surface,keycap,icon,icon-key,start-key,tray}.tsx",
      "src/app/gallery.tsx",
    ],
    ignores: ["**/*.test.{ts,tsx}"],
    rules: { "no-restricted-syntax": ["error", ...ONE_LOOK] },
  },
]);
