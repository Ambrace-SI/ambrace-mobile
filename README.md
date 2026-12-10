# ambrace-mobile

Ambrace app for Android and iOS, built with React Native and Expo. It talks to the same backend as the webapp (`ambrace-backend`) and streams viva audio straight to Gemini Live.

- Plan, architecture and phases: [docs/mobile-plan.md](docs/mobile-plan.md)
- Build order and local testing: [docs/build-plan.md](docs/build-plan.md)
- Epic: [AMBRACE-94](https://ambrace.atlassian.net/browse/AMBRACE-94)

## Run it on this PC

Needs Node 24, JDK 17 and the Android SDK (`JAVA_HOME` and `ANDROID_HOME` set). No Expo or Play account is needed.

```powershell
Copy-Item .env.example .env.local   # once; pick the backend address
npm install
emulator -avd ambrace_pixel         # or connect a phone with USB debugging
npm run android                     # builds, installs and opens "Ambrace Dev"
```

After the first build, `npm start` is enough: code changes reload in about a second. Rebuild with `npm run android` only after adding a native library or changing `app.config.ts`.

To use a backend running on this PC, set `EXPO_PUBLIC_API_BASE_URL=http://localhost:8080` and run `adb reverse tcp:8080 tcp:8080`.

Sound (echo, delay, Bluetooth) must be judged on a real phone, not the emulator.

### Sign-in

Email and password, or "Continue with Google". The app has its own Cognito app client (the **mobile** one), so `EXPO_PUBLIC_COGNITO_CLIENT_ID` is that client's id (see `.env.example`; the same settings go in the EAS environments).

"Continue with Google" never opens a browser. Android's own account sheet (Credential Manager, the native module in `modules/ambrace-google-id`) returns a Google ID token, `POST /api/v1/auth/google` tells the app which account it belongs to, and Cognito's custom sign-in checks the token before issuing our tokens. Each request to Google carries a fresh nonce, so the token is new every time. Only one sign-in or sign-up runs at a time, whichever screen or key started it (`src/lib/auth/auth-action.ts`), and every sign-in first removes whoever was signed in on the phone. It needs a development or release build, not Expo Go, and three things per environment:

1. A Google Cloud OAuth client of type **Android** for the app id (`in.ambrace.app.dev` or `in.ambrace.app`) and the SHA-1 of each key that signs it, in the same Google project as the web client.
2. Those Android client ids in the backend's `google_android_client_ids` (Terraform), then a backend deploy.
3. The Google **web** client id in `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` (`.env.local` and the EAS environment). Without it the Google button is not shown.

If the sheet closes with no error right after an account is chosen, the build's package name or signing key (SHA-1) is not registered on an Android OAuth client: Google reports that as a cancel.

### Windows: keep the folder path short

The Android native build fails on Windows when a generated file path passes 260 characters (`ninja: error: mkdir(...): No such file or directory`). Two ways out:

- Proper fix (needs an administrator): turn on Windows long paths (`LongPathsEnabled`), as the Expo docs describe.
- Without admin: keep the real folder at a short path such as `D:\am` and, if wanted, link the usual location to it with `mklink /J`. Run builds from the short path.

`react-native-gesture-handler`, `react-native-reanimated` and `react-native-worklets` are part of the native build (UI v2 uses them for the sidebar and the mark). They have the longest paths in the project; the build was checked from `D:m` on 2026-12-08, for 32-bit and 64-bit phones.

## Checks

```powershell
npm run format:check; npm run lint; npm run typecheck; npm run test:coverage; npx expo-doctor
```

## Releases

All releases are manual GitHub Actions runs. Builds happen in the EAS cloud.

| Workflow            | Branch                            | What it does                                                               |
| ------------------- | --------------------------------- | -------------------------------------------------------------------------- |
| Checks              | every pull request                | Format, lint, types, tests, expo-doctor                                    |
| Release Development | `master`, `Ambrace-*`             | `BUILD` a test app, or `UPDATE` test apps over the air                     |
| Release Production  | `release` only, reviewer approval | `BUILD` and send to Play / TestFlight, or `UPDATE` store apps over the air |

One-time setup: an Expo account and project (`eas init`), an `EXPO_TOKEN` secret in the `development` and `production` GitHub Environments, and store upload keys added in EAS (`eas credentials`).
