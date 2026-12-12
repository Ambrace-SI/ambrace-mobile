import type { ConfigContext, ExpoConfig } from "expo/config";

/**
 * Two apps are built from this one project so they can sit side by side on a
 * phone: "Ambrace Dev" for testing and "Ambrace" for the store. The variant
 * comes from APP_VARIANT, which eas.json sets per build profile; a local
 * `expo run:android` has none and gets the dev app.
 */
type AppVariant = "dev" | "prod";

const variant: AppVariant = process.env.APP_VARIANT === "prod" ? "prod" : "dev";
const isDev = variant === "dev";

const INK = "#0b0b10";

/** The EAS project ambrace.si/ambrace-mobile (AMBRACE-121); not a secret. */
const EAS_PROJECT_ID = "8c78f9ab-ab33-4ec8-96c5-9ae27d9b46b0";

/**
 * Upload the JavaScript source maps to PostHog during a release build, so a
 * crash's stack reads as file and line (AMBRACE-115). Off unless asked for:
 * the upload needs PostHog's `hog` CLI and a key, and without them the build
 * would fail. See docs/crash-reporting.md.
 */
const uploadSourceMaps = process.env.POSTHOG_UPLOAD_SOURCEMAPS === "1";

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: isDev ? "Ambrace Dev" : "Ambrace",
  owner: "ambrace.si",
  slug: "ambrace-mobile",
  version: "0.1.0",
  orientation: "portrait",
  scheme: isDev ? "ambrace-dev" : "ambrace",
  userInterfaceStyle: "automatic",
  icon: "./assets/images/icon.png",
  android: {
    package: isDev ? "in.ambrace.app.dev" : "in.ambrace.app",
    // Android crops the adaptive icon to the launcher's shape and shows only
    // the middle two thirds, so this layer is the logo kit's maskable icon
    // (mark at 47% of the width, inside the safe zone) rather than icon.png.
    adaptiveIcon: {
      foregroundImage: "./assets/images/adaptive-icon.png",
      backgroundColor: INK,
    },
  },
  // An over-the-air update only reaches builds whose native code matches it.
  runtimeVersion: { policy: "fingerprint" },
  // Over-the-air updates from EAS Update. Each build listens to the channel its
  // eas.json profile names (preview or production). An update downloads in the
  // background at launch and is used from the next launch, so opening the app
  // never waits on the network.
  updates: { url: `https://u.expo.dev/${EAS_PROJECT_ID}` },
  plugins: [
    "expo-router",
    [
      "expo-splash-screen",
      {
        backgroundColor: INK,
        // The still mark. The launch screen draws the same mark at the same
        // size and place, then sets it moving.
        image: "./assets/images/splash-mark.png",
        imageWidth: 120,
      },
    ],
    "expo-status-bar",
    "expo-secure-store",
    "expo-font",
    "expo-localization",
    // A rebuild of the same bundle finds its map already there; that is fine.
    ...(uploadSourceMaps
      ? [
          ["posthog-react-native/expo", { skipOnConflict: true }] as [
            string,
            object,
          ],
        ]
      : []),
    [
      "react-native-audio-api",
      {
        // A viva runs only while the app is on screen, so no background
        // audio and no foreground service.
        iosBackgroundMode: false,
        androidForegroundService: false,
        androidPermissions: [
          "android.permission.RECORD_AUDIO",
          "android.permission.MODIFY_AUDIO_SETTINGS",
        ],
        iosMicrophonePermission:
          "Ambrace uses the microphone so you can speak with your examiner.",
      },
    ],
    [
      "expo-build-properties",
      // Plain http is needed only to reach a backend running on the
      // developer's PC, so the store app never allows it.
      { android: { usesCleartextTraffic: isDev } },
    ],
  ],
  experiments: { typedRoutes: true },
  extra: { appVariant: variant, eas: { projectId: EAS_PROJECT_ID } },
});
