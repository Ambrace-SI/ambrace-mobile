# Ambrace mobile app: plan

Epic: [AMBRACE-94](https://ambrace.atlassian.net/browse/AMBRACE-94). Written 2026-12-05. Status: draft for review. Build order and local testing: [build-plan.md](build-plan.md).

## 1. Decision

Build the Android and iOS apps with **React Native + Expo** in this repo. Prove the live voice loop on real phones first (phase 1). If it cannot be made reliable, fall back to wrapping the static webapp with Capacitor.

**v1 ships on Android only** (decided 2026-12-05). Most Indian school students are on Android and Play review is faster. iOS comes later as its own piece of work (Apple developer account, Sign in with Apple, Apple's children's rules); the code stays cross-platform so nothing is thrown away.

| Option                      | Verdict                                                                                                                                                                                     |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| React Native + Expo         | Chosen. Same language and state libraries as the webapp, native audio with the phone's own echo cancellation, cloud iOS builds from Windows, over-the-air fixes.                            |
| Capacitor around the webapp | Fallback. Reuses the frozen voice engine, but audio runs in a browser view (weaker control of echo, Bluetooth, calls), Google blocks sign-in inside it, and Apple can reject thin wrappers. |
| Flutter / Swift + Kotlin    | Rejected. No code reuse, new language, no gain at our size.                                                                                                                                 |

## 2. Scope

**v1 (Android, students only; parity with the student side of app.ambrace.in):** sign-in (email + password, Google), onboarding, chapter and topic picker, live viva, feedback report, history, groups and join codes, set vivas, settings, account deletion.

**Teachers stay on the web for v1** (decided 2026-12-05). A teacher who signs in on the app is told to use app.ambrace.in. The teacher area (AMBRACE-99) is deferred until after launch.

**Not in v1:** iOS, the teacher area, push notifications, offline vivas, tablets-specific layouts, in-app purchases, background audio.

## 3. Architecture

```
Phone app ──(Cognito access token)──► api(-dev).ambrace.in   FastAPI on Lambda (unchanged)
    │                                   └─ POST viva start → short-lived Gemini token
    └──(WebSocket, 16 kHz PCM up / 24 kHz PCM down)──► Gemini Live   (never via our backend)
```

Nothing changes in the invariants: the phone never holds a long-lived Gemini key, the backend never proxies audio, the transcript goes to the backend at the end, feedback has no score, and no audio, transcript or personal detail is logged or sent to analytics.

Layers mirror the webapp: `app/` screens → `src/store/` (Zustand) → `src/lib/` clients (`api`, `auth`, `gemini`, `audio`).

```
app/                 Expo Router screens: (auth), (student), (teach), onboarding
src/components/      UI building blocks
src/store/           Zustand stores
src/lib/api/         axios client, typed errors, React Query hooks
src/lib/auth/        Amplify config, token storage adapter
src/lib/gemini/      live client, message processor, transcript assembler, recovery
src/lib/audio/       native capture and playback, resampler, audio-session control
src/theme/           brand tokens (colours, type, spacing)
lib/curriculum/      Selection rules; the catalog itself is fetched from the backend
```

## 4. Stack

| Area            | Choice                                                                                    | Why                                                                                                                                                                     |
| --------------- | ----------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Framework       | Expo, latest stable SDK (58 at the time of writing), development builds, New Architecture | Stable-only rule. Expo Go cannot load the native audio module.                                                                                                          |
| Language        | TypeScript strict                                                                         | Same as webapp.                                                                                                                                                         |
| Navigation      | Expo Router                                                                               | File-based, same mental model as the Next.js App Router.                                                                                                                |
| Server state    | TanStack Query + axios                                                                    | Same as webapp; the axios error handling ports directly.                                                                                                                |
| Client state    | Zustand                                                                                   | Same as webapp.                                                                                                                                                         |
| Auth            | `aws-amplify` v6 + `@aws-amplify/react-native`                                            | Same Cognito pools and the same access-token contract with the backend.                                                                                                 |
| Audio           | `react-native-audio-api` (Software Mansion)                                               | Mirrors the browser audio API the webapp uses, has system echo cancellation and an official full-duplex voice guide. Second choice: `@speechmatics/expo-two-way-audio`. |
| Styling         | Typed brand tokens + `StyleSheet`, small in-house component set                           | NativeWind v5 (Tailwind v4) is still a release candidate; v4 needs Tailwind v3. Revisit when v5 is stable.                                                              |
| Animation       | `react-native-reanimated`                                                                 | Waveform, timer, transitions on the UI thread.                                                                                                                          |
| Forms / phone   | `libphonenumber-js`                                                                       | Same E.164 rule as webapp.                                                                                                                                              |
| Analytics       | `posthog-react-native`, no PII, no session replay                                         | Same rules as webapp.                                                                                                                                                   |
| Crash reports   | Sentry (free tier) with PII scrubbing, or PostHog error tracking                          | Decide in phase 2; one tool is enough.                                                                                                                                  |
| Tests           | Jest (`jest-expo`) + React Native Testing Library; Maestro for a few end-to-end flows     | Standard for Expo.                                                                                                                                                      |
| Build / release | EAS Build, Submit, Update, driven by manual GitHub Actions                                | See section 9.                                                                                                                                                          |

## 5. Voice engine (the risky part)

The webapp records and plays audio with browser AudioWorklets. React Native has none, so capture and playback are rewritten on native audio; everything above them is reused.

**Reused from the webapp (copied, with their tests):** `message-processor.ts`, `transcript-assembler.ts`, `live-recovery.ts`, the conclusion watchdog, tool handlers, and the resampling and packet logic in `public/audio-input-pipeline.js` / `audio-output-pipeline.js`, which have no browser dependencies.

**Rewritten:**

- **Capture:** `AudioRecorder.onAudioReady` gives float samples at the hardware rate → resample to 16 kHz → PCM16 → base64 → `audio/pcm;rate=16000` frames, with the same packet size, backpressure and drop accounting as the web recorder.
- **Playback:** 24 kHz PCM16 from Gemini → queued buffer playback, with the same jitter buffer and instant flush when the student interrupts.
- **Audio session:** play-and-record in voice-chat mode so the phone's echo canceller is on; loudspeaker by default; Bluetooth and wired headsets allowed. Handle route changes and interruptions (incoming call, alarm, another app taking audio).
- **Transport:** try `@google/genai` first (the webapp's `live-client-sdk.ts`); if it leans on browser APIs, use a raw WebSocket to the constrained Live endpoint with the short-lived token. One React Native developer reported token connections closing at once, so this is tested on day one.
- **Lifecycle:** screen stays awake during a viva. If the app goes to the background the viva pauses and ends cleanly after a short grace period; no background-audio entitlement in v1.

**Go / no-go test (AMBRACE-96)** on one low-end (2–3 GB RAM) and one mid-range Android phone, full 5-minute viva:

| Check                              | Pass                                                   |
| ---------------------------------- | ------------------------------------------------------ |
| Loudspeaker echo                   | Examiner never answers its own voice                   |
| Interruption                       | Student can cut in; playback stops within about 300 ms |
| Speech-to-reply delay              | No worse than the webapp on the same network           |
| Audio glitches                     | No audible gaps or speed changes over 5 minutes        |
| Bluetooth earphones, wired headset | Capture and playback switch without a restart          |
| Incoming call, app backgrounded    | Viva ends cleanly; transcript still saved              |
| Weak network (throttled 3G)        | Recovery logic reconnects or ends with a clear message |
| Transcript                         | Matches what the webapp would store                    |

## 6. Sign-in

- Email + password through Amplify, same flows as the webapp.
- Google through Android's own account sheet (Credential Manager) and Cognito's custom sign-in; no browser opens (AMBRACE-119, see the README). Never in an embedded web view; Google blocks it.
- **iOS, later:** Apple's guideline 4.8 very likely requires Sign in with Apple next to Google. Cognito supports Apple as an identity provider at no cost. Not needed for the Android launch.
- Tokens go in encrypted device storage (Keychain / Keystore via `expo-secure-store`) through Amplify's custom storage hook. iOS has rejected single values above about 2 KB, so the adapter splits long values; covered by a test with real-size tokens.
- The app only ever sends the **access token** to the backend, as today.

## 7. Backend changes

Small, all in `ambrace-backend`, and **deferred**: the app is built first against the backend as it is on `master` (see [build-plan.md](build-plan.md)).

1. _Superseded by AMBRACE-112 and AMBRACE-119: the app has its own `mobile` client with no redirect addresses; see the README._ `infra/app/cognito.tf`: **reuse the existing web app client** (decided 2026-12-05; no separate mobile client). Raise `refresh_token_validity` from 30 to 180 days, which also applies to the web, and add the app's redirect addresses (`ambrace://auth/callback`, `ambrace://auth/signout`; dev variant `ambrace-dev://…`) to `auth_callback_urls` / `auth_logout_urls`. Same user pool, so accounts and data are shared with the web. Needs the `security-auditor` pass. Until this lands the app signs in with email and password only; Google sign-in follows.
2. Account deletion endpoint, if one does not exist yet. Both stores require deletion from inside the app.
3. Later: a minimum-supported-version value the app checks at start, so very old builds can be asked to update.

CORS needs no change; native apps send no `Origin` header.

## 8. Quality bar

- **Unit tests:** all copied voice logic keeps its tests; new resampler, PCM encoder, token-storage adapter, API error mapping and stores are tested. Coverage threshold enforced in CI as on the webapp.
- **Frozen engine:** once phase 1 passes, the mobile voice files get the same checksum test as the webapp.
- **End to end:** three Maestro flows (sign in, start and finish a short viva against dev, open a report), run by hand before each store release.
- **Devices:** every release is smoke-tested on a low-end and a mid-range Android phone.
- **Accessibility:** contrast ≥ 4.5:1, touch targets ≥ 44×44, screen-reader labels, font scaling. Hindi (Devanagari) text renders with the brand font.
- **Performance budgets:** cold start under 3 s on the low-end phone; Android download size under 40 MB.
- **Privacy:** no audio, transcripts, prompts, names, school details or phone numbers in logs, analytics or crash reports. Screenshots are not blocked.

## 9. Environments and release pipeline

|                    | Development                          | Production                       |
| ------------------ | ------------------------------------ | -------------------------------- |
| API                | `api-dev.ambrace.in`                 | `api.ambrace.in`                 |
| App id             | `in.ambrace.app.dev` ("Ambrace Dev") | `in.ambrace.app` ("Ambrace")     |
| Branch             | `master` or `Ambrace-*`              | `release` only                   |
| EAS build profile  | `preview` (installable test build)   | `production` (store build)       |
| Update channel     | `preview`                            | `production`                     |
| GitHub Environment | `development`                        | `production` (reviewer approval) |

Both apps install side by side on one phone.

**How mobile teams do this today, and what we follow:**

1. **Checks on GitHub Actions** for every pull request: format, lint, types, unit tests with coverage, `expo-doctor`. No secrets.
2. **Builds in EAS's cloud**, not on GitHub runners. iOS needs macOS machines and signing; EAS does both and keeps the signing keys. GitHub Actions only starts the build.
3. **Manual releases**, like the backend and webapp: a `workflow_dispatch` run with an operation.
   - `BUILD`: a new native build. Dev gives an installable test build; prod builds and sends it to the Play internal track / TestFlight.
   - `UPDATE`: an over-the-air JavaScript update to the builds already installed.
4. **Fingerprint runtime version:** each build is stamped with a hash of its native code. An update only reaches builds with the same hash, so a JavaScript update can never land on a build it would crash. If native code changed, `UPDATE` reaches nobody and a `BUILD` is needed.
5. **Promotion to the public** stays a human step in Play Console / App Store Connect: internal → closed testing → staged rollout (10% → 50% → 100%).
6. **Secrets:** GitHub holds one secret per environment, `EXPO_TOKEN`. Store upload keys (Play service account, App Store Connect API key) and signing keys live in EAS. App settings baked into a build (API URL, Cognito pool and client ids, PostHog key) are public values and live in EAS environment variables.

Files: `.github/workflows/checks.yml`, `_release.yml`, `release-dev.yml`, `release-prod.yml`, and `eas.json`.

**Versioning:** the user-facing version (`1.0.0`) is set by hand in `app.config.ts`; build numbers are counted by EAS. Over-the-air updates are for fixes only; anything a reviewer would see as a new feature goes through a store release.

**Rollback:** a bad update is rolled back by republishing the previous one (`eas update:rollback`); a bad store build is halted in the console and the previous build re-promoted.

## 10. Store readiness and children's data

Our users are minors, so this is planned early and built into phase 2, not bolted on at the end. **Get legal advice before launch; the notes below are engineering planning, not legal advice.**

- **India DPDP Act:** verifiable parental consent is required before processing data of anyone under 18, with no tracking or targeted ads. Rules were notified in November 2025 with phased enforcement, reported as about 18 months for most duties (around May 2027). Whether Ambrace qualifies for the educational-institution exemption is a legal question.
- **Google Play:** declare the target age groups honestly. Including under-13s brings the Families policy (approved SDKs only, no advertising id, stricter data rules). Fill in the Data safety form: microphone audio is sent to Google Gemini for the live viva; transcripts and profile data are stored by us.
- **Also required:** in-app account deletion, a reachable privacy policy, a demo account for reviewers.
- **Apple (later, not v1):** age-rating questionnaire, privacy labels, guideline 1.3 / 5.1.4 if listed in the Kids category (recommendation: list in Education, not Kids), Sign in with Apple, microphone purpose string.
- **Account:** register Google Play as an **organisation** (needs a D-U-N-S number; allow 2–4 weeks). Organisation accounts are reported to be exempt from Google's rule that new personal accounts run a closed test with 12 testers for 14 days. Start this in week 1; it is the longest wait in the plan.

## 11. Phases

Estimates assume one developer and are rough.

| Phase        | Ticket       | Work                                                                                                                           | Exit                                                             | Estimate                   |
| ------------ | ------------ | ------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------- | -------------------------- |
| 0 Foundation | AMBRACE-95   | Repo, this plan, Expo scaffold, CI checks, EAS project, release workflows                                                      | Green PR checks; a manual run gives an installable Android build | 3–4 days                   |
| 1 Voice test | AMBRACE-96   | Bare app: sign in, start viva, live audio, save transcript                                                                     | Go / no-go table in section 5 passes on both Android phones      | 1–2 weeks                  |
| 2 App shell  | AMBRACE-97   | Auth flows, secure tokens, onboarding, navigation, theme and components, API client, analytics, crash reports, consent screens | A new student can sign up and reach an empty home                | 2 weeks                    |
| 3 Student    | AMBRACE-98   | Picker, viva screen, report, history, groups, set vivas                                                                        | Every student screen of the webapp works                         | 3 weeks                    |
| 5 Launch     | AMBRACE-100  | Play listing, declarations, deletion, closed test, staged rollout, runbook                                                     | Live on Google Play                                              | 1.5–2 weeks + review waits |
| Later        | AMBRACE-99   | Teacher area                                                                                                                   | Deferred until after launch                                      | 1.5–2 weeks                |
| Later        | not ticketed | iOS release                                                                                                                    | Deferred                                                         | about 2 weeks + review     |

Total to the Android launch: roughly 8–10 weeks. Start in parallel in week 1: the Google Play developer account (D-U-N-S), legal review of consent, app icon and store art.

## 12. Risks

| Risk                                                       | Likelihood | Mitigation                                                                                |
| ---------------------------------------------------------- | ---------- | ----------------------------------------------------------------------------------------- |
| Echo cancellation unreliable on cheap Android phones       | Medium     | Phase 1 tests it first; second audio library; headphone prompt; Capacitor fallback        |
| Audio callbacks stutter when the JavaScript thread is busy | Medium     | Keep the viva screen light; move resampling off the main thread if measured               |
| Gemini short-lived token misbehaves outside a browser      | Low–medium | Day-one test; raw WebSocket path                                                          |
| Store rejection over children's data                       | Medium     | Section 10 built in from phase 2; legal review; honest declarations                       |
| Parental-consent design delays launch                      | Medium     | Decide the consent flow in phase 2, not phase 5                                           |
| Drift between web and mobile voice logic                   | Medium     | Copied files keep their tests and a checksum; extract a shared package only when it hurts |
| EAS free-plan build limits                                 | Low        | Builds are manual and few; over-the-air updates cover JavaScript fixes                    |

## 13. Costs

Google Play registration: US$25 once. (Apple Developer Program, US$99 a year, only when iOS starts.) EAS: free plan to start (limited builds a month; check current limits). GitHub Actions: free minutes cover the checks. AWS: no new resources, so the $0 target holds.

## 14. Open decisions

Decided on 2026-12-05: the repo is public like the other three (so the `master-protection` ruleset applies), v1 is student-only and Android-only, the mobile app reuses the web Cognito app client, and the app is built and tested locally before any backend change or store account.

Still open:

1. **Minimum age and consent flow** (legal input).
2. **Crash reporting tool:** decided: PostHog error tracking (AMBRACE-115, [crash-reporting.md](crash-reporting.md)).

## 15. Sources

- Expo SDK releases: https://expo.dev/changelog/sdk-58 · New Architecture: https://docs.expo.dev/guides/new-architecture
- CI/CD: https://docs.expo.dev/tutorial/cicd/production · https://expo.dev/blog/expo-fingerprint-github-actions · https://expo.dev/blog/5-ota-update-best-practices-every-mobile-team-should-know
- Audio: https://docs.swmansion.com/react-native-audio-api/docs/guides/building-a-full-duplex-voice-ai-assistant/ · https://docs.swmansion.com/react-native-audio-api/docs/inputs/audio-recorder/
- Gemini Live: https://ai.google.dev/gemini-api/docs/live-api/ephemeral-tokens · https://ai.google.dev/gemini-api/docs/live-api/get-started-websocket
- Auth: https://docs.amplify.aws/react-native/frontend/auth/sign-in · https://docs.expo.dev/versions/latest/sdk/securestore
- Styling: https://www.nativewind.dev/v5/getting-started/installation
- Stores: https://support.google.com/googleplay/android-developer/answer/14151465 · https://developer.apple.com/app-store/review/guidelines/ · https://developer.apple.com/kids/
- DPDP: https://www.livelaw.in/articles/dpdp-child-data-rules-demand-edtech-platforms-555317 · https://www.orfonline.org/expert-speak/dpdp-rules-and-the-future-of-child-data-safety
