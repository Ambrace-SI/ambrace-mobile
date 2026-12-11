# Crash and error reporting (AMBRACE-115)

Testers' phones break in ways we cannot see. To fix a crash we need its
stack trace (file and line), the app version and build, the screen it
happened on, and the device and Android version. The product events already
sent before it are the steps that led there. We do not need the student's
name, email, phone, school or anything they said, and none of it is sent.

## Who covers what

| Failure                                              | Reported by                                             | Notes                                                                                      |
| ---------------------------------------------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Uncaught JavaScript error (fatal in a release build) | PostHog, `errorTracking.autocapture.uncaughtExceptions` | Saved on the phone and sent on the next launch.                                            |
| Unhandled promise rejection                          | PostHog, `unhandledRejections`                          |                                                                                            |
| A screen that failed to draw                         | PostHog, from `CrashScreen` (`captureError`)            | Expo Router's error boundary; the student sees "Something went wrong" and can retry.       |
| An error the app caught and wants to see             | PostHog, `captureError(error, properties)`              | `src/lib/analytics/posthog.ts`.                                                            |
| Native (Java/Kotlin, C/C++) crash, ANR               | Google Play Console, Android vitals                     | Free, from Play-installed apps. Not PostHog in v1.                                         |
| Network failures                                     | Not reported as errors                                  | The screens show them; product events record what failed (`viva_start_failed` and others). |

Console errors are not captured. React logs every render error there as well,
so each one would be reported twice.

Play Console's Android vitals measure user-perceived crash rate and ANR rate.
Above 1.09% (crashes) or 0.47% (ANRs) of daily users overall, or 8% on one
phone model, Play can show the app less. A fatal JavaScript error in a release
build ends the app, so it counts there too. Play shows it as a native
exception without a useful JavaScript stack, so PostHog gives the stack.

Native crash capture in PostHog needs `@posthog/react-native-plugin`, a new
native dependency and a native symbol upload. Left out until Play Console
shows native crashes we cannot read there.

## What leaves the phone

Each report holds the error's kind (`TypeError`), its message with personal
details removed, the stack, and what PostHog adds to every event:
`$app_version`, `$app_build`, `$app_namespace` (`in.ambrace.app.dev` for the
dev app, `in.ambrace.app` for the store app, so this is the variant), device
model and OS version. Each report also has `screen`, the route it happened on
(`/(app)/report/[id]`, never the ids in the address;
`src/lib/analytics/screen.ts`).

Before any error report is sent (`before_send` → `scrubErrorEvent` in
`src/lib/analytics/privacy.ts`):

1. Anything shaped like an email becomes `[EMAIL]`, and 10 to 15 digits with
   phone separators become `[PHONE]`. Dates, line numbers and session ids stay.
2. Every web or socket address loses its query (`?name=...`), where a name or
   a code travels. Credentials are removed from every event, as before.
3. The signed-in student's name (whole and each part), school, school address
   and phone become `[PERSONAL]`. They are held in memory from sign-in
   (`identifyStudent`) and forgotten at sign-out (`forgetStudent`). They are
   never sent anywhere.
4. Text is cut at 500 characters, since longer text is more likely a pasted
   conversation than a message.

Stack frames are not changed: file and function names come from our code.

Proof: `src/lib/analytics/privacy.test.ts`, `posthog.test.ts` and
`identity.test.ts` check each rule. On the phone, the gallery's test error
carries a made-up email, phone and address, and its report must show them
removed.

What this cannot catch: a name the app never knew (a classmate's name in an
error) or personal text in an unusual shape. That is why error messages in
our own code never include what the student typed.

## Consent: crash reports follow analytics (provisional)

This is a working choice, not a settled one. Students are children, so
whether crash reports may be tied to a person needs a privacy (DPDP) decision
before the public release.

Crash reports are sent exactly when analytics are: when a PostHog key is built
into the app. They go to the same PostHog person as the student's events.

Why they are not "essential diagnostics" sent regardless:

- An anonymous crash report would lose the steps before the crash (the
  events tied to the same person), which is half of what makes a crash
  fixable at our scale.
- Tied to a person, a crash report is analytics data about that person, so it
  belongs under the same choice as the rest.
- Play Console already covers the crashes that affect store visibility, from
  every Play user, with no SDK.

When the consent flow for under-18s lands (AMBRACE-100), turning analytics
off must turn crash reports off too. Today both follow the one switch, so
nothing more is needed then. This decision is to be copied into the privacy
notes.

If the decision is that crash reports must not be tied to a person, the
smallest change is to send them with `$process_person_profile: false` in
`captureError` and `before_send`: reports still arrive, without the person.

## Known gaps

- PostHog starts on first use, so an error thrown before the app first
  touches analytics (very early start-up) is not reported. Play Console still
  sees it if it closes the app.
- The scrub misses personal text in shapes it does not look for: an email
  written URL-encoded (`%40`), or a phone number written in Devanagari
  digits.

## Source maps

A release build ships Hermes bytecode, so a raw stack is unreadable. The map
from bytecode to file and line is uploaded to PostHog at build time:

- `metro.config.js` uses `getPostHogExpoConfig`, which stamps each bundle and
  its map with the same debug id. Harmless when nothing is uploaded.
- `app.config.ts` adds PostHog's Expo plugin only when
  `POSTHOG_UPLOAD_SOURCEMAPS=1`. The plugin hooks the Gradle release build to
  run `hog error-tracking upload`. It stays off by default, because without
  `hog` and a key the build would fail.
- On EAS, `eas-build-pre-install` (`scripts/eas-install-hog.mjs`) installs
  `hog@1.2.1` when the flag is set.

To turn it on for EAS builds, set these in the EAS environment (development,
preview, production):

| Name                        | Value                                                                      | Visibility |
| --------------------------- | -------------------------------------------------------------------------- | ---------- |
| `POSTHOG_UPLOAD_SOURCEMAPS` | `1`                                                                        | plain text |
| `HOG_PROJECT_ID`            | the PostHog project id                                                     | plain text |
| `HOG_HOST`                  | `https://us.posthog.com` or `https://eu.posthog.com`, matching the project | plain text |
| `HOG_PERSONAL_API_KEY`      | a personal API key with only the `error_tracking:write` scope              | secret     |

For a local release build (`gradlew assembleRelease`, see the README):

```powershell
npm install --global hog@1.2.1
hog auth login
$env:POSTHOG_UPLOAD_SOURCEMAPS = "1"
npx expo prebuild --platform android --clean
```

then build as usual. `hog auth login` asks for your PostHog sign-in in the
browser; no key is stored in the project.

An over-the-air update (`eas update`) has new JavaScript and so needs its own
maps: `npx expo export --dump-sourcemap`, then
`hog error-tracking upload dist --kind hermes`.

In PostHog, error tracking must be on for the project (Settings → Error
tracking → exception autocapture). The free allowance is 100,000 exceptions a
month.

## Why PostHog and not Sentry or EAS Observe

- **PostHog** is already in the app and the account exists: no new SDK, no
  new vendor holding student data, and reports sit beside the events that led
  to them. 100,000 exceptions a month free. Source maps come through its Expo
  plugin and `hog`.
- **Sentry** is the more mature crash tool and captures native crashes too.
  But it is a second SDK and a second processor of children's data, and its
  free plan (5,000 errors a month, one user) has no integrations. We would
  switch if PostHog's stacks prove unreadable.
- **EAS Observe** is about app performance metrics, not error reports with
  stacks. I could not confirm its crash features from the docs, so it is not
  considered here.

## How to prove it works

In a dev release build, with source maps uploaded:

1. Gallery (`ambrace-dev://gallery`) → Crash reporting test → **Send a test
   error**. In PostHog → Error tracking, a `Test error` issue appears within a
   minute. Its stack names `src/app/gallery.tsx`, and its message shows
   `[EMAIL]`, `[PHONE]` and the address without `?name=`.
2. **Crash the app**: the app closes. Open it again; a `Test crash` issue
   appears with the same checks.
3. On both: `$app_version`, `$app_build`, `$app_namespace =
in.ambrace.app.dev` and `screen = /gallery`.
