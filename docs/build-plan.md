# Ambrace mobile: build plan (local first)

How we build the Android app, in what order, and how each step is tested on your own machine before any Expo or Play account exists. The why and the overall design are in [mobile-plan.md](mobile-plan.md). Written 2026-12-05.

## 1. Ground rules

1. **Riskiest thing first.** Live two-way audio is the only part that can sink the project, so it is proved in milestone 3, before any real screens.
2. **Vertical slices.** Every milestone ends with something you can run on a phone and judge, never a half-layer.
3. **Small reviewable changes.** One branch and one pull request per milestone, named `Ambrace-{ticket}-{description}`. Nothing is committed until you have tested it on the phone and said so.
4. **Tests arrive with the code,** not after. Pure logic (audio maths, message parsing, API errors, stores) is unit-tested; screens get a few behaviour tests; the voice loop gets a written test record.
5. **No backend changes for now.** The app is built against `ambrace-backend` as it is on `master`. Everything that needs a backend change is listed in section 6 and done later in one backend pull request.
6. **No accounts needed to build.** The app is compiled on this machine and installed over USB. Expo, EAS and Play accounts are only needed at the deploy step (section 7).
7. **Same invariants as the web:** short-lived Gemini token only, backend never carries audio, no audio / transcript / personal detail in logs or analytics, feedback has no score.

## 2. How local testing works

```
Windows PC                                   Android phone (USB)
  Metro bundler  ──── JavaScript, live reload ────►  "Ambrace Dev" app (built here, debug build)
  Jest unit tests                                        │
  (optional) local backend :8080 ◄── adb reverse ────────┤  API calls
                                                         └─► Gemini Live (direct, over the phone's internet)
```

- **Building:** `npx expo run:android` compiles a debug build with the Android tools on this PC and installs it on the connected phone. After that, JavaScript changes reload in about a second; a rebuild is needed only when a native library is added.
- **Which backend:** two choices, switched by one env value in `.env.local`.
  - **Dev API** (`https://api-dev.ambrace.in`, dev Cognito pool). Default. Nothing else to run.
  - **Local backend** (`uv run uvicorn app.main:app --port 8080` with DynamoDB Local, as in the backend README). The phone reaches it through `adb reverse tcp:8080 tcp:8080`, so the app still calls `http://localhost:8080`. Plain `http` is allowed in the dev build only.
- **Sign-in while testing:** email and password. It needs no redirect, so it works with the existing web app client and no backend change. Google sign-in is added later (section 6).
- **Real phone vs emulator:** the emulator is fine for screens and API work. Anything about sound (echo, delay, Bluetooth, calls) is only valid on a real phone, ideally a cheap one.
- **Checks before every pull request,** all runnable locally: `npm run format:check`, `lint`, `typecheck`, `test:coverage`, `npx expo-doctor`. The same commands run in `checks.yml`.

### Machine setup (done 2026-12-05)

Installed on this PC under `D:/Android`, with `JAVA_HOME`, `ANDROID_HOME`, `ANDROID_AVD_HOME` and `PATH` set for the user account:

- JDK 17 (Microsoft build) in `D:/Android/jdk-17`.
- Android SDK (command-line tools, platform tools, emulator, Android 16 platform and system image) in `D:/Android/Sdk`. Android Studio is not needed.
- An emulator named `ambrace_pixel` (Pixel 7, Android 16). It uses the PC's microphone and speakers, so screens and a basic viva can be tried on the computer.

For a real phone: enable Developer options and **USB debugging**, connect by cable, accept the prompt. Open a new terminal after the install so the new `PATH` is picked up.

## 3. Milestones

Each row is one pull request. "You test" is the hands-on check on the phone before it is committed.

### Stage A: prove it (go / no-go)

| #   | Ticket     | What is built                                                                                                                                                                                                                                                                      | You test                                                                                                                                                                                        | Done when                                                                                    |
| --- | ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| M1  | AMBRACE-95 | Expo project (latest stable SDK, TypeScript strict, Expo Router), ESLint, Prettier, Jest, env handling (`APP_VARIANT`, API URL, Cognito ids), dev and prod app ids, a status screen that calls the backend `/health`. Includes the plan, workflows and `eas.json` already drafted. | App opens on the phone and shows "backend reachable" for both the dev API and a local backend.                                                                                                  | All five checks pass locally; app installs and reloads from this PC.                         |
| M2  | AMBRACE-96 | Amplify configured for the Cognito pool; email + password sign-in and sign-out; tokens kept in encrypted storage; axios client that attaches the access token and maps errors; `GET /api/v1/me`. Bare screens.                                                                     | Sign in with a dev account, see your profile, kill and reopen the app and still be signed in, sign out.                                                                                         | Token storage, error mapping and auth state are unit-tested.                                 |
| M3  | AMBRACE-96 | The voice loop: `POST /viva/start` with a fixed chapter, native capture (16 kHz) and playback (24 kHz), Gemini Live connection, transcript, `conclude-viva`, `feedback`. Voice logic copied from the webapp with its tests. A diagnostics panel (levels, dropped packets, delay).  | A full 5-minute viva on a low-end and a mid-range phone, on loudspeaker, then the checklist in mobile-plan.md section 5 (echo, interrupting, delay, Bluetooth, call, background, weak network). | Results written to `docs/voice-test-record.md`. **Decision: go, or fall back to Capacitor.** |

Nothing in stage B starts until M3 is a "go".

### Stage B: build the student app

| #   | Ticket     | What is built                                                                                                                                                                                                                                                                                            | You test                                                                                       | Done when                                                                           |
| --- | ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| M4  | AMBRACE-97 | Brand tokens (colours, fonts incl. Devanagari, spacing), core components (button, input, card, sheet, toast, loading / empty / error states), navigation shell, sign-up with email code, forgot password, onboarding (`PUT /me`: name, class, phone number), teacher accounts pointed to app.ambrace.in. | Create a brand-new account end to end and land on home.                                        | Screens match the brand rules; contrast and touch-target checks pass.               |
| M5  | AMBRACE-98 | Chapter and topic picker from the curriculum catalog; the real viva screen (microphone permission flow, timer, waveform, reconnect, end early via `abandon`); handling of calls, Bluetooth changes and backgrounding.                                                                                    | Pick a chapter, take a viva, interrupt it in every way you can think of.                       | Viva engine files are checksum-frozen like the web's.                               |
| M6  | AMBRACE-98 | Feedback report (growth stages), history list, session detail, rename, delete.                                                                                                                                                                                                                           | Finish a viva, read the report, find it in history, rename and delete it.                      | Report matches the web for the same session.                                        |
| M7  | AMBRACE-98 | Groups: joined list, invite preview, join by code, leave; set vivas: pending list and starting one.                                                                                                                                                                                                      | Join a group made on the web, take a set viva, confirm the teacher sees the result on the web. | Web and app show the same data for one account.                                     |
| M8  | AMBRACE-98 | Settings and account screens, offline and expired-session handling, PostHog events without personal data, crash reporting.                                                                                                                                                                               | Use the app with flight mode on and off; confirm no personal data in analytics.                | Every student screen of the webapp has an app equivalent (parity checklist ticked). |

### Stage C: make it shippable

| #   | Ticket      | What is built                                                                                                                                                        | You test                                                                | Done when                                    |
| --- | ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- | -------------------------------------------- |
| M9  | AMBRACE-100 | Accessibility pass (screen reader, font scaling), cold-start and app-size budgets, three Maestro end-to-end flows, release build tested locally, low-end phone pass. | The release build (not the debug build) on the cheapest phone you have. | Budgets in mobile-plan.md section 8 are met. |

### Where it stands (2026-12-06)

M1 to M8 are built on the branch `Ambrace-95-mobile-foundation` and were checked on the Android emulator against the dev backend (`api-dev.ambrace.in`): sign-in and sign-out, the session surviving a restart, chapter picker, a live viva with the examiner's voice and captions, finishing to a report, history with rename and delete, joining a group by code, a set viva from start to "Done", profile edits, light and dark themes, starting with no connection, and the screen shown when a screen fails to draw.

Still open:

- **Sound on a real phone.** The emulator has no usable microphone, so echo, delay, Bluetooth and phone-call interruptions are unjudged. This is the M3 go / no-go and needs a person with a phone.
- **Sign-up, email code and password reset.** The screens open; nobody has completed them with a real mailbox yet.
- **Google sign-in and deleting an account** wait for the backend change in section 6.
- **Crash reporting to a service.** The app shows a recovery screen and sends an `app_crashed` event when analytics are on; a crash service (for example Sentry) needs an account first.
- **M9** (accessibility pass, budgets, Maestro flows, release build) has not started.

## 4. What each pull request must have

- The ticket key in the title (`AMBRACE-96: …`), a short description of what changed and how it was tested, screenshots or a short clip for screens.
- Green checks.
- New logic covered by tests; no drop in coverage.
- No new dependency without a one-line reason; exact versions that `expo-doctor` accepts.
- Docs updated when behaviour or setup changes.

## 5. Order of work inside the voice milestone (M3)

M3 is where the risk is, so it is itself staged, each step testable alone:

1. Play a known 24 kHz tone and a recorded examiner clip through the playback queue. (Is playback clean?)
2. Record the microphone, resample to 16 kHz, save, and compare with the web pipeline's output for the same input. (Is capture correct?)
3. Play and record together on loudspeaker and measure how much of the playback leaks into the recording. (Is echo cancellation on?)
4. Connect to Gemini Live with the short-lived token and exchange one turn.
5. Full viva with transcript, interruption, recovery and conclusion.

If step 3 fails on the cheap phone with the first audio library, the second library is tried before any conclusion is drawn.

## 6. Deferred backend work (one pull request, later)

Decided 2026-12-05: reuse the existing web app client; no separate mobile client.

- `infra/app/cognito.tf`: raise `refresh_token_validity` from 30 to 180 days. This applies to the web as well, since the client is shared.
- _Superseded by AMBRACE-119: Google sign-in uses Android's account sheet and needs no redirect addresses; see the README._ Add the app's sign-in and sign-out redirect addresses (`ambrace://…`, `ambrace-dev://…`) to `auth_callback_urls` / `auth_logout_urls`. Only after this can **Google sign-in** be added to the app; until then the app offers email and password only.
- Account deletion endpoint, if missing (Play requires deletion from inside the app).
- Optional: a minimum-supported-version value the app checks at start.

## 7. Deploy step (after the app works locally)

Only now are accounts created:

1. Expo account and project; `EXPO_TOKEN` in the `development` and `production` GitHub Environments; first cloud build through **Release Development**.
2. Google Play developer account as an organisation (the D-U-N-S wait is long; consider starting the paperwork earlier even though nothing else depends on it).
3. Consent flow and declarations for children's data, store listing, closed testing, staged rollout (AMBRACE-100).

## 8. Rough timeline

One developer; estimates, not promises.

| Stage | Milestones             | Time                         |
| ----- | ---------------------- | ---------------------------- |
| A     | M1–M3                  | about 2–3 weeks              |
| B     | M4–M8                  | about 5–6 weeks              |
| C     | M9, backend PR, deploy | about 2 weeks + review waits |
