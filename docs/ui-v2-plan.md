# Ambrace mobile: UI v2 implementation plan

Written 2026-12-08. Design source: the "Tactile v2" page of the design canvas,
frames `Tactile2Glass*.dc.html` (light) and `Tactile2GlassDark*.dc.html` (dark).
Code base: `ambrace-mobile` (`D:\am`), Expo 58, React Native 0.88, Hermes, new
architecture, Android only, students only.

Progress:

| Phase                 | Ticket      | State                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| --------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 0. Spike              | AMBRACE-102 | Libraries installed at Expo 58's versions and linked. Debug build from `D:\am` on Windows succeeds for `armeabi-v7a`, `arm64-v8a` and `x86_64` (2026-12-08); the gallery was checked on an Android 16 emulator in light, dark, full and lite. Today's app runs smoothly on a Galaxy J6+ (2018, Android 10, 32-bit, 3.6 GB), tested by hand. Not yet measured: frame rates of the new look and a viva with the new libraries, on that phone                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| 1. Style kit          | AMBRACE-102 | Built: tokens, recipes, tiers, motion, `Surface`, `Keycap`, `IconKey`, `StartKey`, `Icon`, `Tray`, `Row`, `Mark`, lint guard, contrast test, `/gallery`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| 2. Launch             | AMBRACE-103 | Built: Ink splash with the still mark, `LaunchScreen` over the first screen (greeting, then a 250 ms fade, held at most 600 ms), `MarkLoader` in place of the spinner, `useLaunch` store, phone prompt waits for the launch. Checked on the Android 16 emulator from a cold start. The glide to the dial is left for phase 3, when Home has a dial. Not yet checked on the Galaxy J6+ or in a release build                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| 3. Shell and Home     | AMBRACE-104 | Built: tabs removed (one stack, `/vivas`), `AppDrawer` (menu key, swipe from anywhere, Back closes), Home with the dial, glass dock and Start key, one picker sheet with three steps, language menu (English only), teacher chip, `expo-blur` removed. Checked on the Android 16 emulator against the dev API: light, dark, both tiers, and a 360 × 640 dp screen (the dial shrinks to fit, down to 120 dp). Not done: the "Help" row (there is nowhere for it to go yet), the launch mark gliding into the dial, a real viva started from the new Home, TalkBack, and the Galaxy J6+                                                                                                                                                                                                                                                                                                                                                            |
| 4. History            | AMBRACE-105 | Built, app only. Changed 2026-12-08 at Kaushal's request: there is no separate history screen. The past vivas are listed inside the sidebar under a "Your vivas" key that folds them away (`src/features/history/vivas-section.tsx`): flat rows in one tray with a "more" key, a sheet with Rename and Delete, "Show older vivas" for the next page. `/vivas`, search and the month headings are gone. Checked on the Android 16 emulator against the dev API in light and dark. No backend change for now, so rows show a report or no-report icon and the date only, and there is no "Take again"; both wait for `curriculum_selection` in the history answer (section 7). Not seen on a phone: the empty and error states, rename and delete going through (tests only)                                                                                                                                                                       |
| 5a. Inner screens     | AMBRACE-106 | Built: report, group, join and profile on the primitives, each with the new `TopBar` (key and title) on the page colour. `Button` is now a v2 key everywhere it is used (Ink for the main action, raised for the second), so sheets and the 5b screens already show the new keys on their old backgrounds. `AssignedCard` is gone; its wording lives in `src/lib/groups/assigned-detail.ts`. Checked on the Android 16 emulator against the dev API in light and dark: report (assessed, too little said, preparing), group, join (code step), profile with its edit and sign-out sheets. Not seen on screen: join's confirm and already-member steps, a group with a viva still to do or with none, the report's feedback prompt, error states, and the restyled keys on the live viva and sign-in screens. Fields and chips inside sheets keep the old look until 5b                                                                           |
| 5b. First-run screens | AMBRACE-107 | Built: sign-in, sign-up, reset password, onboarding and the crash screen sit on the page colour with the v2 keys; the phone prompt follows because every sheet now sits on the page colour. Shared parts took the look too: text fields and notices are sunken wells (an outline appears for focus or an error), chips are keycaps (the chosen one is the Ink key with the Ember point), the country code is a keycap, the password field says Show or Hide. The gallery has a Forms section and opens each first-run screen, so they can be seen while signed in. Checked on the Android 16 emulator in light and dark through the gallery and the profile sheets. Not seen on screen: the phone prompt itself, the email-code steps of sign-up and reset, onboarding's board and school steps (they come after a save), and the lite tier. `teacher.tsx` and the live viva screen are not converted, so their fields sit on the old background |
| 6. Proof              | AMBRACE-108 | Partly done, results in [ui-v2-proof.md](ui-v2-proof.md). On a Samsung SM-E476B (Android 17, release build): cold start 0.5 to 0.6 s, sidebar 78 to 105 frames a second, every screen opens. On the emulator: 160% text, lite tier, reduced motion, screen-reader names and 44dp targets pass, after two Home fixes for large text. Missed: install size is up 6.5 MB against a 4 MB target. Open: a 2020-class phone, a full 5-minute viva, TalkBack by hand                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |

## 0. Facts checked in the repo (not assumptions)

| Fact                                                                                                                                                                                          | Where it was checked                                                       | What it means                                                                                                                                                                                                          |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `boxShadow` draws outer shadows from Android 9 (API 28) and inset shadows from Android 10 (API 29)                                                                                            | `ReactAndroid/.../OutsetBoxShadowDrawable.kt`, `InsetBoxShadowDrawable.kt` | Below those versions nothing is drawn, so the `lite` tier must not use `boxShadow` at all                                                                                                                              |
| `backgroundImage` (linear gradients) is a normal style in RN 0.88                                                                                                                             | `StyleSheetTypes.js`                                                       | No gradient library is needed                                                                                                                                                                                          |
| The app's lowest Android is 7 (API 24)                                                                                                                                                        | `react-native/gradle/libs.versions.toml`                                   | Three shadow situations exist: API 24–27, 28, 29+                                                                                                                                                                      |
| `react-native-gesture-handler` 3.5.1, `react-native-reanimated` 4.8.1, `react-native-worklets` 0.14.1 and `react-native-drawer-layout` 4.2.13 are already installed as parts of `expo-router` | `npm ls`                                                                   | They are not in our `package.json`, and their versions are newer than Expo 58 expects (`~3.3.0`, `4.7.1`, `0.13.0` in `expo/bundledNativeModules.json`). They must be added as our own dependencies at Expo's versions |
| Those three are switched off in the native build because of long Windows paths                                                                                                                | `package.json` `expo.autolinking.exclude`, README line 33                  | Switching them on needs a new debug build and a path-length check                                                                                                                                                      |
| `react-native-svg` is not installed                                                                                                                                                           | `node_modules`                                                             | One new native package, at Expo's version 15.16.0                                                                                                                                                                      |
| All current animations already run off the JavaScript thread                                                                                                                                  | `useNativeDriver: true` in `voice-orb.tsx`, `sheet.tsx`, `feedback.tsx`    | The viva orb is already safe; leave it alone                                                                                                                                                                           |
| Curriculum files load one class at a time                                                                                                                                                     | `src/lib/curriculum/selectors.ts` lines 100–107                            | Startup does not parse all eight files                                                                                                                                                                                 |
| History items carry `title`, `topic`, `class_level`, `started_at`, `session_type`, `status` only                                                                                              | `ambrace-backend/app/schemas/viva.py` line 205                             | No subject, no chapter id. The session does store `curriculum_selection` (`app/db/models.py` line 75) but the history answer leaves it out: see section 7                                                              |
| `master` already contains the whole AMBRACE-101 redesign                                                                                                                                      | `git diff master Ambrace-95-mobile-foundation` is empty                    | New branches start from `origin/master`                                                                                                                                                                                |
| The backend rewrites `topic` to "Chapter: Topic 1, Topic 2" when topics were picked                                                                                                           | `ambrace-backend/app/schemas/viva.py` lines 150–156                        | Matching history items to chapters by name is unsafe                                                                                                                                                                   |
| The sidebar library has no system-Back handling, no focus move, and ignores the phone's reduced-motion setting                                                                                | `react-native-drawer-layout/src/views/Drawer.native.tsx`                   | We add the first two; the third is accepted because the sidebar only moves with a finger or a tap                                                                                                                      |
| The native splash shows no image today                                                                                                                                                        | `app.config.ts` gives only a background colour                             | The still mark is a new asset                                                                                                                                                                                          |

## 1. Goals and limits

1. The chosen design, built once as reusable parts, so every screen looks the same.
2. Gestures that feel native: the sidebar follows the finger.
3. A launch that uses the logo animation from the web app.
4. A history screen in the same style.
5. A viva that runs smoothly on a 2020 phone (Android 10, 3 GB RAM).

Not in this work: the voice engine (`src/lib/gemini`, `src/lib/hooks/viva`,
`viva-store`), iOS, the teacher side, Hindi and Hinglish
examiners (the menu shows them as "Soon"). Backend: one small additive change only (section 7).

## 2. Architecture

### 2.1 Three layers of style

Screens may use layer 3 only.

| Layer         | File                                           | Holds                                                                               |
| ------------- | ---------------------------------------------- | ----------------------------------------------------------------------------------- |
| 1. Tokens     | `src/theme/tokens.ts`                          | Palette, semantic colours (light, dark), spacing, corners, type scale, touch target |
| 2. Recipes    | `src/theme/surfaces.ts`, `src/theme/motion.ts` | Named surface looks and named timings, each resolved for theme and tier             |
| 3. Primitives | `src/components/ui/*`                          | Components that apply the recipes                                                   |

Surface recipes (values copied from the canvas frames; light shown):

| Recipe          | Fill                                                | Edge                | Shadows (full tier)                                | Used by                         |
| --------------- | --------------------------------------------------- | ------------------- | -------------------------------------------------- | ------------------------------- |
| `raised`        | 145° `#F7F6FB` → `#E1E0E7`                          | 1 px white 70%      | `-10 -10 24` white 90%, `12 14 28` ink 16%         | Dial outer ring, trays          |
| `raisedSmall`   | 145° `#F7F6FB` → `#E4E3EA`                          | 1 px white 70%      | `-3 -3 8` white 85%, `3 4 8` ink 14%               | Top-bar keys, chips, list trays |
| `sunken`        | `#E6E5EC`                                           | none                | inset `5 5 12` ink 14%, inset `-5 -5 12` white 90% | Dial well, icon wells, fields   |
| `glass`         | white 80% → 45%                                     | 1 px white top edge | `0 12 26` ink (soft)                               | Subject, Chapter, Topic islands |
| `glassLocked`   | white 30%                                           | none                | none                                               | A locked island                 |
| `keyInk`        | `rgb(44,43,52)` → `rgb(22,21,28)` → `rgb(11,11,16)` | 1 px white 12%      | one drop shadow                                    | Start key only                  |
| `keyInkPressed` | same, moved down 3 px                               | same                | shadow reduced                                     | Start key held down             |
| `flat`          | page tone                                           | none                | none                                               | Rows inside a tray              |

Dark values come from the dark frames (Graphite `#1C1B25` ground, Mist glass
16% → 5%, shadow `0 12 26` black 55%). The light source is always top left.

Tiers (decided once at launch in `src/theme/tier.ts`, readable with `useTier()`):

| Tier   | Rule (first guess, tuned in phase 0) | What recipes do                                                                                                                                        |
| ------ | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `full` | Android 10 or later (API 29+)        | As in the table above                                                                                                                                  |
| `lite` | Android 9 or earlier                 | No `boxShadow`. Raised = Android `elevation` + 1 px light top edge + gradient. Sunken = darker fill + 1 px dark top edge. Glass = same fill, no shadow |

The rule is by Android version only, because that is what decides which shadows
can be drawn. A memory rule is added only if phase 0 shows the target phone
(Android 10, 3 GB) is slow on `full`. A hidden switch in the dev build forces
either tier, so both are measured on the same phone.

### 2.2 Primitives (`src/components/ui/`)

| Component                                          | Purpose                                                     | Notes                                                                      |
| -------------------------------------------------- | ----------------------------------------------------------- | -------------------------------------------------------------------------- |
| `Surface`                                          | A view with a recipe: `<Surface look="raised" radius="lg">` | The only place recipes are applied                                         |
| `Keycap`                                           | Pressable surface: rest, pressed, locked, selected          | Press swaps to the pressed recipe within one frame; no shadow is animated  |
| `IconKey`                                          | Round 48 dp keycap with one icon                            | Menu, language, back, settings                                             |
| `StartKey`                                         | The black Start key                                         | Light haptic on press                                                      |
| `Icon`                                             | `<Icon name="menu" size={24} />`                            | Material Symbols Rounded as SVG paths, generated file, only the icons used |
| `Tray` + `Row`                                     | A raised group with flat rows and hairlines                 | History, sidebar, profile                                                  |
| `Sheet`, `ConfirmSheet`                            | Existing; restyled only                                     | Keeps its own tested drag code                                             |
| `Popover`                                          | Small anchored menu                                         | Language menu                                                              |
| `Skeleton`, `StatePanel`, `Text`, `Button`, fields | Existing; restyled through tokens                           |                                                                            |

Brand parts (`src/components/brand/`): `Mark` (still, SVG, exact logo
geometry), `AnimatedMark` (greet, arrive, breathe), `MarkLoader` (the one
loading indicator), `LaunchScreen`.

### 2.3 Folders

```
src/app/                 routes only: each file renders one feature screen
src/features/home/       HomeScreen, Dial, SelectionDock, PickerSheet, TeacherChip, AppDrawer, LanguageMenu, use-home-selection
src/features/history/    HistoryScreen, VivaRow, sections.ts (grouping), use-take-again
src/components/ui/       primitives
src/components/brand/    the mark and launch
src/theme/               tokens, surfaces, motion, tier, theme
src/lib/                 unchanged
```

Older screens (report, group, profile, auth, onboarding, viva) stay where they
are and move into `src/features/` only when their phase touches them.

### 2.4 Guards that keep it consistent

1. ESLint `no-restricted-syntax`: outside `src/theme/` no hex or `rgb()` colour
   literal, and no `boxShadow`, `elevation`, `backgroundImage` or `shadow*` key.
2. `src/theme/tokens.test.ts`: every text-on-surface pair is at least 4.5:1,
   in both themes; Ember never carries white text.
3. A dev-only route `/gallery` shows every primitive and recipe, light and
   dark, both tiers. A new screen is built from what is there.
4. Reanimated and gesture-handler are imported only in `src/theme/motion.ts`,
   `src/components/brand/` and `AppDrawer`; screens call helpers.

## 3. Gestures

Setup:

1. `npx expo install react-native-gesture-handler react-native-reanimated react-native-worklets react-native-svg`, and add `react-native-drawer-layout` as a direct dependency. This pins Expo 58's versions.
2. Remove the three from `expo.autolinking.exclude`; update README line 33.
3. `npx expo-doctor`, then a new debug build. The build fingerprint changes, so this is a new native build, not an over-the-air update.
4. No Babel or Metro change: `babel-preset-expo` adds the worklets plugin itself.
5. Jest: add gesture-handler's `jestSetup`, and the reanimated and worklets mocks, to `src/test-helpers/jest-setup.ts`.

The sidebar is `Drawer` from `react-native-drawer-layout`, mounted inside the
Home route only (it brings its own gesture root). We do not write a drawer.
If the Windows build cannot link these libraries, the fallback is a small
drawer written like the existing sheet (`PanResponder` + `Animated`).

| #   | Where                           | Gesture                                                  | Result                                                | Detail                                                                                                                                                              |
| --- | ------------------------------- | -------------------------------------------------------- | ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Home                            | Swipe right, starting anywhere on the screen             | Sidebar follows the finger and opens                  | `swipeEdgeWidth` = screen width. Not edge-only: on Android 10+ the left edge belongs to the system Back gesture, so an edge-only swipe would go back out of the app |
| 2   | Sidebar open                    | Swipe left, tap the dimmed area, or system Back          | Sidebar closes                                        | Library default velocity and distance thresholds                                                                                                                    |
| 3   | Home                            | Tap the menu key                                         | Sidebar opens                                         | Same drawer, for people who do not swipe                                                                                                                            |
| 4   | History, report, group, profile | System Back gesture                                      | Goes back                                             | Nothing custom; no second swipe-back of our own                                                                                                                     |
| 5   | Any sheet                       | Drag the top of the sheet down, tap outside, system Back | Sheet closes                                          | Existing behaviour, kept                                                                                                                                            |
| 6   | History, sidebar lists          | Pull down                                                | Refresh                                               | Native `RefreshControl`                                                                                                                                             |
| 7   | History row                     | Long press (500 ms, light haptic)                        | Actions sheet: Take again, Rename, Delete             | No swipe-to-delete: it collides with gestures 1 and 4 and is easy to trigger by accident                                                                            |
| 8   | Keycaps                         | Press                                                    | Pressed look in one frame; Start gives a light haptic |                                                                                                                                                                     |
| 9   | Language menu                   | Tap outside or system Back                               | Closes                                                |                                                                                                                                                                     |
| 10  | Live viva                       | All swipes                                               | Nothing                                               | Back asks before ending, as today. The sidebar does not exist on this screen                                                                                        |

Rules: the sidebar swipe is on only while Home is the top screen and no sheet
or menu is open. The dial is not pressable. There are no horizontal scrollers
on Home, so gesture 1 has nothing to fight with.

Sidebar: width = the smaller of 86% of the screen and 340 dp, slides over the
page, dimmed area uses `colors.scrim`. We write two things the library lacks:
system Back closes it (`useBackToClose`), and TalkBack focus moves to the
"Menu" title on open and back to the menu key on close. Pressing a sidebar row
closes the sidebar first and then opens the screen, so Back returns to a clean
Home. The menu key shows a small Ember dot while a teacher's viva is waiting.

## 4. Navigation

Tabs are removed. One stack:

| Route           | Screen                  | Reached from               |
| --------------- | ----------------------- | -------------------------- |
| `/`             | Home (with the sidebar) | Launch                     |
| `/vivas`        | History                 | Sidebar row "Your vivas"   |
| `/group/[id]`   | Group                   | Sidebar group row          |
| `/join` (modal) | Join with a code        | Sidebar                    |
| `/profile`      | Profile and settings    | Sidebar bottom row         |
| `/report/[id]`  | Report                  | History row, end of a viva |
| `/viva`         | Live viva               | Start key                  |

Removed: `(tabs)/_layout.tsx`, `(tabs)/groups.tsx` (its list is now the
sidebar's Groups section), `components/app/tab-bar.tsx`, `BlurTargetView`, the
`expo-blur` package.

Edits this forces (all in phase 3):

- `components/ui/screen.tsx`: drop `useTabBarSpace` and the `tabs` prop (every screen uses `Screen`).
- `(app)/_layout.tsx` line 89: replace `Stack.Screen name="(tabs)"` with `index` and `vivas`.
- Move `(tabs)/index.tsx` and `(tabs)/history.tsx` up one level (history becomes `vivas.tsx`).
- `lib/auth/routes.ts`: `GROUPS_PATH` goes, `HISTORY_PATH` becomes `/vivas`.
- `(tabs)/index.tsx` line 152 (`router.push("/groups")`) and `group/[id].tsx` line 80 (the "Your groups" back label): point at Home.
- Regenerate the typed routes.

Sidebar content, top to bottom: "Menu"; **From your teacher** (set vivas; tap
loads it on Home and closes the sidebar; empty line when none); **Groups**
(rows, then "Join with a code"); **Your vivas** (one row, opens `/vivas`);
bottom: Help, then the profile row (initial, name, class and board, settings key).

## 5. Home

| Part           | Behaviour                                                                                                                                                                             |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Top bar        | Menu key left, language key right. Nothing else                                                                                                                                       |
| Greeting       | "Hi {first name}, ready to talk?" Sora Light 26                                                                                                                                       |
| Dial           | 232 dp: raised ring, sunken well, raised cap, the mark at 88 dp. Arcs and dot are grey until a chapter is chosen, then arcs take the text colour and the dot turns Ember              |
| Under the dial | Chapter name (Sora 22) and "subject · topic"; before a choice, the empty title and hint                                                                                               |
| Teacher chip   | Shown when a set viva waits: "Friction, from 8A Science · Fri". Tap loads it                                                                                                          |
| Dock           | Three glass islands in a row (Subject, Chapter, Topic), Start island below. They unlock in order; the next one to press carries a small Ember dot; Topic defaults to "Entire chapter" |
| Picker         | One sheet, three steps, reusing `src/lib/curriculum/selection.ts`                                                                                                                     |
| Start          | Disabled look until a chapter is chosen; then hands a `VivaLaunch` to `/viva` exactly as today                                                                                        |

State lives in `use-home-selection` (subject, chapter, topics, source: own or
teacher). The last subject is remembered on the phone, as today.

Home never scrolls, so the sidebar swipe has no vertical scroller to compete
with. To fit small screens (360 × 640 dp) the dial flexes between 120 and
232 dp. Large text: the greeting and dock labels stop growing at 130%, because
they sit in fixed keys; the chosen chapter under the dial, and every other
screen, grows to 160%. TalkBack reads full names on every key.

## 6. Launch and loading

Web timings are 1.6 s and 1.7 s; the phone version is shorter.

| Step                                                    | What is on screen                                                                                              | Timing                                                                                              |
| ------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| 1. Native splash                                        | Ink background, still mark, centred                                                                            | Until JavaScript is ready                                                                           |
| 2. Greet                                                | Same mark, same place and size. Arcs open 9° and settle; the Ember dot travels 300° round the orbit into place | Arcs 700 ms, curve (0.16, 1, 0.3, 1). Dot 900 ms from 100 ms, curve (0.45, 0, 0.15, 1). Total 1.0 s |
| 3. Wait                                                 | Dot breathes (scale 1 → 1.18, 3.6 s loop)                                                                      | Only while fonts, session or profile are still loading                                              |
| 4. Hand-off to Home                                     | The mark glides and shrinks into the dial; Ink fades to the page                                               | 450 ms                                                                                              |
| 4b. Any other first screen (sign-in, onboarding, error) | Plain fade                                                                                                     | 250 ms                                                                                              |

Rules:

- The greet plays while the app loads. If loading ends early it finishes fast: the launch is never held longer than 600 ms for its own sake. A warm return to the app shows no launch.
- "Ready" means: fonts loaded or failed, session known, and for a signed-in person the profile request answered or failed.
- The fade (4b) is built first, for every first screen, and is what phase 2 ships. The glide (4) is a separate last task limited to one day: Home reports where its dial mark sits, the launch mark animates to that box, then Home's own mark is shown. If it is not clean in a day, the fade stays.
- Structure change needed: today `src/app/_layout.tsx` draws nothing until fonts and session are ready, and the profile is loaded lower down in `(app)/_layout.tsx`. New: the root always draws the launch overlay (the mark needs no font); the stack mounts under it when fonts and session are ready; a small `useLaunch` store lets `(app)/_layout.tsx` report "profile answered". The overlay leaves when the store says ready.
- The phone-number prompt is a system `Modal` and would draw above the overlay, so it waits until the launch is done.
- Native splash: a new PNG of the still mark, `imageWidth: 120`; the JavaScript mark is drawn at the same 120 dp, centred in the full window. The match is checked on Android 11 and on Android 12+ (which masks the icon to a circle; the mark is round, so it fits).
- Reduced motion: still mark, then a fade.
- How it is drawn: three layers, each its own view holding one small SVG (left arc, right arc, dot), rotated as views so the motion runs off the JavaScript thread.
- `MarkLoader` (the breathing mark, 40 dp) replaces every spinner, including "One moment". Lists keep skeletons.

## 7. History ("Your vivas")

Superseded 2026-12-08: the list now lives inside the sidebar, with no screen
of its own (see the progress table). The table below is the earlier design,
kept for the row and sheet decisions that still hold.

| Part                      | Decision                                                                                                                                                                                                          |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Entry                     | One row in the sidebar. The list itself is never inside the sidebar                                                                                                                                               |
| Top bar                   | Back key, title "Your vivas", search key once there are 6 or more                                                                                                                                                 |
| Sections                  | "This week", then one per month ("November", "October 2025")                                                                                                                                                      |
| Section look              | One `Tray` per section; rows are flat with hairlines. One shadow per section, not per row                                                                                                                         |
| Row                       | 40 dp sunken well with the subject icon; chapter name; second line "Science · 21 Nov". "Ended early" or "In progress" as a quiet tag. A "more" key at the end. Row height at least 72 dp, growing with large text |
| No score                  | As today: no number, no stage, no ranking in the list                                                                                                                                                             |
| Tap                       | Finished viva opens its report; others show why there is none (existing wording)                                                                                                                                  |
| "More" key, or long press | Sheet: Take again, Rename, Delete. The visible key means nobody has to know the long press, and TalkBack can reach it                                                                                             |
| Loading                   | Five skeleton rows; `MarkLoader` at the foot while the next page loads                                                                                                                                            |
| Empty                     | The dial with a grey dot, "Your vivas will appear here", and a Start key that returns to Home                                                                                                                     |
| Error                     | Existing `StatePanel` with "Try again"                                                                                                                                                                            |

Data gap: the list has no subject and no chapter id. Matching by name on the
phone was considered and rejected: the backend rewrites `topic` when topics are
picked, 77 chapter names contain ": " themselves, and some names repeat across
subjects in classes 11–12.

Update 2026-12-08: the backend change below is put off, and phase 4 shipped
without it (see the progress table). The rest of this section is what to do
when it is picked up.

Decision: one small backend change, originally planned for phase 4. `VivaSessionSummary` gains an
optional `curriculum_selection` (already stored on the session; add it to the
schema and to the `include` set in `viva_service.py` around line 232). It is
additive, so the web app is unaffected. On the phone: when it is present, show
the subject icon and name and offer "Take again" (it becomes a `VivaLaunch`
directly); when it is absent, show a neutral icon, the date only, and no
"Take again".

Existing hooks stay: `useHistory`, `useRenameViva`, `useDeleteViva`, `describe.ts`.

## 8. Performance budget

| Rule                                                                        | Why                                                                                                                                                                                  |
| --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| No live blur anywhere                                                       | The page behind the islands is plain, so blur would cost GPU time and change nothing                                                                                                 |
| Every animation we write is transform or opacity, off the JavaScript thread | The viva's audio work owns that thread. Exception: the sidebar library also changes width and stacking order per frame; it is measured in phase 0 and is never present during a viva |
| Shadows never animate; a press swaps a whole recipe                         | Redrawing blurred shadows per frame is the costly part                                                                                                                               |
| Live viva screen: Ink, the existing orb, no raised or glass surfaces        | Nothing new competes with audio                                                                                                                                                      |
| Lists: fixed row height, one shadow per section                             | Smooth scrolling                                                                                                                                                                     |
| Fonts added: Sora Light and Sora Regular only                               | JetBrains Mono and the Devanagari font are left out; the phone's own font draws "हिंदी"                                                                                               |
| Fallback if the dial is slow on old phones                                  | Draw the dial's three rings once as an image per theme behind the same `Dial` component                                                                                              |

These are targets, not measurements; phases 0 and 6 produce the numbers.
On a 2020 phone (Android 10, 3 GB): cold start to the greet animation
under 2.5 s; Home and the sidebar at 55 frames a second or better; a full
5-minute viva with no audio gaps in the existing voice telemetry; install size
up by no more than 4 MB.

## 9. Phases

One ticket under the mobile epic and one branch from `origin/master` per phase
(`Ambrace-{ticket}-{description}`). From phase 3 on, every phase is one commit on a single branch, `Ambrace-94-ui-v2`. Nothing is committed before review. Each
phase ends with format, lint, typecheck, tests, and light and dark screenshots.

| Phase                 | Size        | Scope                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Done when                                                                                                                                                                       |
| --------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0. Spike              | S           | Throwaway branch. Section 3 setup, build on Windows. One screen with the dial, four islands, the sidebar and the mark animation. On the old phone: frame rates on both tiers, and **a full 5-minute viva with the new native libraries linked**, compared with today's voice telemetry. Emulators at API 27, 28 and 29 for what is drawn                                                                                                                                                                                                                                                                                              | Build works from `D:\am`; numbers written down; tier rule fixed; the viva is as clean as today; go or fall back per item. **Phase 1 does not start without the real-phone run** |
| 1. Style kit          | M           | Tokens v2, recipes, tier, motion, primitives, icons, brand `Mark`, lint guard, contrast test, `/gallery`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Gallery correct in both themes and tiers                                                                                                                                        |
| 2. Launch             | S           | Splash config, `LaunchScreen`, `MarkLoader`, hand-off                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Cold start has no flash and no spinner                                                                                                                                          |
| 3. Shell and Home     | L           | Remove tabs with the edits listed in section 4, stack routes, `AppDrawer`, language menu, Home, picker sheet, empty state, teacher chip                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Matches the canvas frames; gestures 1–3, 5, 8, 9 work                                                                                                                           |
| 4. History            | M           | Backend: `curriculum_selection` on history items (its own branch and PR in `ambrace-backend`, with a test). App: `/vivas` as in section 7                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Gestures 6 and 7 work; paging, rename, delete still pass their tests                                                                                                            |
| 5a. Inner screens     | M           | Report, group, join, profile on the primitives                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | No old card styles in these files                                                                                                                                               |
| 5b. First-run screens | M           | Sign-in, sign-up, reset, onboarding, phone prompt, crash screen                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Same                                                                                                                                                                            |
| 6. Proof              | M           | Old-phone run of every screen and a full viva, TalkBack, 160% text, reduced motion, both tiers                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Targets in section 8 met, results written to `docs/`                                                                                                                            |
| 7. Sidebar sections   | AMBRACE-104 | Built 2026-12-09 at Kaushal's request. The sidebar now reads: New, Join group, then three lists under quiet titles that fold away when pressed (`FoldSection`): Set by teacher (shown only when something is set), Your groups, All (the past vivas, was "Your vivas"). New closes the menu and clears Home. Home starts with no subject chosen: the last-used subject is no longer restored and the recent-chapters store is removed. Seen by Kaushal on the Samsung in a release build. A release build no longer works from `D:\Ambracembrace-mobile` (Windows' 260-character limit); it was built from a short copy of the folder |

Tests: recipes and tier (unit), `sections.ts` and the take-again matcher
(unit), `Keycap` states, drawer open and close, launch gate (behaviour).
Reanimated's Jest mock is added to `jest-setup.ts`.

## 10. Ready for iOS later

v1 is Android only, but nothing here may need redoing for iPhone. Rules:

| Rule                                                                                                                                                         | Why it saves rework                                                                  |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------ |
| No `Platform.OS` check in any screen or feature file. Platform differences live only in `src/theme/surfaces.ts`, `src/theme/tier.ts` and `src/lib/platform/` | iPhone support becomes edits to three places                                         |
| `tier.ts` returns `full` on iOS; the `lite` recipes (Android `elevation`) are never used there                                                               | `boxShadow`, inset shadows and `backgroundImage` are drawn on every supported iPhone |
| Every inner screen has a visible Back key in its top bar                                                                                                     | iPhone has no system Back button; Android's gesture still works too                  |
| All edges use safe-area insets; no fixed status-bar or navigation-bar heights. The dock sits at inset + 18                                                   | Notch, Dynamic Island and home indicator are handled already                         |
| System Back handling goes through one hook, `useBackToClose` (sidebar, menus), which does nothing on iOS                                                     | No scattered `BackHandler` calls                                                     |
| Only cross-platform packages: gesture-handler, reanimated, drawer-layout, `react-native-svg`, `expo-haptics`, `expo-splash-screen`                           | Same code runs on both                                                               |
| The glass look is one recipe behind `Surface look="glass"`                                                                                                   | iPhone can later get real Liquid Glass by changing that one recipe                   |
| Stack screens keep the native slide and, on iPhone, the native swipe-back. The full-width sidebar swipe exists on Home only, which has nothing to go back to | No gesture clash on either platform                                                  |
| Haptics only through `motion.ts` helpers                                                                                                                     | One place to tune per platform                                                       |

Known leftovers, fixed when their screens are touched: direct `BackHandler` use
in `viva.tsx` and `onboarding.tsx`, and the Android-only `statusBarTranslucent`
in `sheet.tsx` (both harmless on iOS).

Not covered here: the iOS bundle id, App Store setup, iOS audio session behaviour and Apple
sign-in. Those belong to the iOS project itself.

## 11. Risks

| Risk                                                           | Likelihood | Answer                                                                                               |
| -------------------------------------------------------------- | ---------- | ---------------------------------------------------------------------------------------------------- |
| Shadows are slow on Android 9–10 phones                        | Medium     | Phase 0 measures; `lite` tier; dial image fallback                                                   |
| Switching on reanimated breaks the Windows build (path length) | Medium     | Phase 0, first task. Fallback: build from an even shorter path or in CI                              |
| Launch hand-off has a visible jump                             | Medium     | One-day limit, then the plain fade                                                                   |
| No old phone to test on                                        | Open       | Emulators prove what is drawn, not speed. The speed targets stay unproven until a real phone is used |
| "Take again" matches the wrong chapter                         | Low        | Exact, single match only; otherwise hidden                                                           |
| Four looks to check (2 themes × 2 tiers)                       | Certain    | `/gallery` shows all four side by side                                                               |
| Phase 5 is larger than it looks (10 screens)                   | Medium     | Split in two; primitives carry most of the change                                                    |

## 12. Independent review (2026-12-08)

A separate reviewer checked this plan against the code. All section 0 facts
were confirmed. What changed because of it:

| Finding                                                                                          | Change made                                                                                          |
| ------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| Gesture packages are at versions Expo 58 does not expect, and are not our dependencies           | Section 3 setup: install at Expo's versions, run `expo-doctor`, new native build                     |
| The viva audio check came last, and the tier rule hid the `full` look from the target phone      | Phase 0 now includes a full viva on a real phone; tiers are by Android version and both are measured |
| Removing the tab bar breaks `Screen` and several routes                                          | Edit list added to section 4                                                                         |
| The launch overlay did not fit how the app gates its first draw; the phone prompt would cover it | Structure change, `useLaunch` store and prompt timing added to section 6                             |
| A forced 1.0 s animation delays returning students                                               | Launch is never held more than 600 ms; fade ships first, glide is an optional last task              |
| The native splash has no image today                                                             | Asset and size stated in section 6                                                                   |
| Matching history items by chapter name fails                                                     | Replaced by one small backend field (section 7)                                                      |
| The sidebar library lacks Back handling and focus moves                                          | We add both (section 3)                                                                              |
| Test setup was understated                                                                       | Jest mocks listed (section 3)                                                                        |
| Home might need to scroll on small screens                                                       | Home never scrolls; the dial flexes (section 5)                                                      |
| Long press was the only way to rename or delete                                                  | A visible "more" key on each row (section 7)                                                         |
| The waiting badge on the tab bar disappears                                                      | Ember dot on the menu key (section 3)                                                                |

Reviewer suggestions not taken, and why:

| Suggestion                                                                               | Why not                                                                                                                             |
| ---------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Drop `react-native-svg`; draw the mark with plain views and use the installed icon fonts | The chosen icons are Material Symbols Rounded, which the installed fonts do not contain, and the logo must match the kit's geometry |
| Drop the gallery route, the lint guard and `src/features/`                               | Consistency and modular code are stated goals; each of these is small                                                               |
| Drop `Popover`                                                                           | The chosen design uses a small menu under the language key                                                                          |
