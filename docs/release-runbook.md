# Release runbook

How the Android app is built, tested and released. The workflows are in
`.github/workflows`; the README's "Releases" table is the short version. The
dev path was proven end to end on 2026-12-11 (AMBRACE-121).

## Two apps, two ways to ship

|                 | Test app ("Ambrace Dev")                    | Store app ("Ambrace")                             |
| --------------- | ------------------------------------------- | ------------------------------------------------- |
| Package         | `in.ambrace.app.dev`                        | `in.ambrace.app`                                  |
| Backend         | `api-dev.ambrace.in`, dev Cognito           | `api.ambrace.in`, prod Cognito                    |
| EAS profile     | `preview` (APK, installed from a link)      | `production` (AAB, sent to Play)                  |
| Update channel  | `preview`                                   | `production`                                      |
| GitHub workflow | Release Development (`master`, `Ambrace-*`) | Release Production (`release`, reviewer approval) |

An app has two layers, and they ship differently:

- **BUILD**: a new native app. Needed when native code changes: a new
  library with native parts, a permission, the icon or splash, an Expo SDK
  upgrade, `app.config.ts` plugins. Takes 15 to 30 minutes on EAS, then has
  to be installed (test app) or reviewed by Google (store app).
- **UPDATE**: a new JavaScript bundle sent over the air to apps already
  installed. For screens, text, styles and logic. Takes about 2 minutes, no
  store review. The phone downloads it in the background at launch and runs
  it from the next launch.

An update only reaches builds with the same native fingerprint
(`runtimeVersion: { policy: "fingerprint" }`), so an update that needs new
native code can never reach an old build and crash it. If native code
changed, the UPDATE run stops before publishing and says so: make a BUILD
instead. A run that passes lists the latest compatible builds, five at most. It
knows which builds exist, not who has installed them or which Play track they
are on.

## Which one do I need?

Ask the release script. It compares the native fingerprint of your code with the
builds on the channel, and publishes nothing:

```powershell
node scripts/publish-update.mjs production android --check
```

Use `preview` for the test app. It lists the compatible builds, or says that a
BUILD is needed. The two apps have different fingerprints, so the
script takes the app variant from `eas.json`; `eas update` on its own does not,
so never run it by hand for the store app.

## Test app

### Build and install

1. GitHub → Actions → **Release Development** → Run workflow on `master` or
   your `Ambrace-*` branch: operation `BUILD`, platform `android`.
2. The job runs the checks, then starts the EAS build and finishes. Follow
   the build on expo.dev (ambrace.si → ambrace-mobile → Builds).
3. On the phone, open the build page and tap **Install** (or scan its QR
   code). Allow the browser to install unknown apps if Android asks.

A build signed by a different key cannot install over the old app (for
example a local build over an EAS one): uninstall Ambrace Dev first.

### Update

1. GitHub → Actions → **Release Development**: operation `UPDATE`, platform
   `android`, and a message saying what changed.
2. On the phone: close the app fully and open it (it downloads the update),
   then close and open it again (it runs it).

## Store app

### One-time setup (not done yet)

- [ ] Play developer account, and the app created in Play Console with
      package `in.ambrace.app`.
- [ ] The **first** AAB uploaded by hand in Play Console (Google needs the
      app to exist before the API can submit). Get it from a production BUILD
      without submit, download the `.aab` from expo.dev.
- [ ] A Google Play service account key added in EAS (`eas credentials`),
      so later builds are submitted automatically.
- [ ] `EXPO_TOKEN` (robot token of the ambrace.si Expo organisation) in the
      GitHub Environment `production`.
- [ ] EAS environment variables for **production**: the same names as
      `.env.example`, with prod values (`api.ambrace.in`, prod Cognito pool
      and mobile client, Google web client, PostHog). Mark the PostHog key
      sensitive.
- [ ] Google sign-in: see below, with the Play **app signing** SHA-1.

### Release

1. Merge into the `release` branch (see the backend's release rules).
2. GitHub → Actions → **Release Production**: operation `BUILD`, platform
   `android`. A reviewer approves the run. The build is sent to the Play
   **internal** track.
3. In Play Console, promote the same build: internal → closed testing →
   production with a staged rollout (for example 10%, 50%, 100%), watching
   Android vitals and PostHog errors at each step. Never rebuild to promote:
   testers must have tested what users get.

### Update installed store apps

A JavaScript-only change: **Release Production** with operation `UPDATE` and a
message. It goes straight to every phone with a matching store build, whichever
Play track it came from (internal, closed testing or production), with no Play
review. The tracks cannot be told apart, so test on Ambrace Dev first. Meant for
fixes; larger features go through a store release. The next BUILD includes the
change too, so new installs have it from the first launch.

## Rolling back an update

An update that misbehaves can be replaced by the previous one:

```powershell
npx --yes eas-cli@28.2.0 update:list --branch preview
```

```powershell
npx --yes eas-cli@28.2.0 update:republish --group <previous group id> --message "Roll back to <what>"
```

Use `--branch production` for the store app. Phones pick it up on their next
two launches, like any update. A bad **build** cannot be rolled back on the
phone: halt the rollout in Play Console and release a fixed build.

## Google sign-in and signing keys

Android's Google sheet only gives a token to an app whose package name and
signing key Google knows, and the backend only accepts a token whose `azp`
(the Android client that asked for it) it knows. So **every signing key
needs two entries**:

1. Google Cloud (the project of the Google web client) → Google Auth
   Platform → Clients → Create client → Android: package name and the key's
   SHA-1. One SHA-1 per client: add a client, do not overwrite one.
2. Backend `infra/app/<env>.tfvars` → `google_android_client_ids`: add that
   client's id, then PLAN / APPLY the backend for that environment.

Missing (1): the account sheet closes without signing in. Missing (2): the
app says "Google sign-in didn't finish".

| Key              | Package              | Where its SHA-1 comes from                                                           | Status |
| ---------------- | -------------------- | ------------------------------------------------------------------------------------ | ------ |
| Local builds     | `in.ambrace.app.dev` | the local debug keystore                                                             | done   |
| EAS test builds  | `in.ambrace.app.dev` | `4C:5C:30:57:5B:A7:C6:6C:19:16:54:DA:70:B0:B7:61:57:BD:4E:23`                        | done   |
| Play (store app) | `in.ambrace.app`     | Play Console → Protected with Play → Play Store protection → Manage Play app signing | to do  |

To read the SHA-1 of any APK: `apksigner verify --print-certs <file>.apk`
(Android SDK build-tools).

## EAS CLI version

The release job runs `npx --yes eas-cli@<EAS_CLI>`, pinned in
`_release.yml`, so a new CLI release never changes a release by surprise.
It is not a project dependency (expo-doctor refuses it) and never a bare
`npx eas`, which would fetch an unrelated npm package. `eas.json`'s
`cli.version` is the oldest CLI the project accepts. To upgrade, change both
in one small pull request and let the checks run.
