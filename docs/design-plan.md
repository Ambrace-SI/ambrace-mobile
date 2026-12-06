# Ambrace mobile: design review and redesign plan

Written 2026-12-06 after looking at every tab, a report and a sheet on the
Android emulator (dark theme) and checking the Expo SDK 58 documentation.
Status: D1 (foundations, floating bar), D2 (Home, chapter flow), D3 (live
viva), D4 (report, Your vivas), D5 (groups, profile, sheets), D6 (sign-in,
onboarding, the microphone screen) and D7 (screen slides, 160% text,
screen-reader names, reduced motion) are built under AMBRACE-101. Sign-in has
no Google button until the backend allows it. D7 was checked on the emulator
only: listening with TalkBack and a slow-phone run still need a real phone.
Your vivas rows cannot show subject, length or stage until the
history API returns them. In D3 the time
left is a thin line under the chapter name, not a ring: a ring needs a drawing
library the app does not otherwise use. Motion uses React Native's own
`Animated`, so `react-native-reanimated` in section 5 was not added.

## 1. The glass question

**Expo's glass effect does not exist on Android.** `expo-glass-effect` wraps
Apple's Liquid Glass, which needs iOS 26. The Expo page lists iOS and tvOS only
and says it "will fallback to regular `View` on unsupported platforms". Our v1
is Android only, so adding it would change nothing on screen.

What Android can do:

| Option                                                   | What you get on Android                                                            | Cost                                                                                  |
| -------------------------------------------------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `expo-glass-effect`                                      | A plain view                                                                       | None, and no effect                                                                   |
| `expo-blur` with `blurMethod="dimezisBlurViewSdk31Plus"` | A real background blur on Android 12 and later, a flat translucent fill below that | GPU work on every frame the content behind it moves; needs a `BlurTargetView` wrapper |
| Third-party shader "liquid glass" libraries              | An imitation of refraction                                                         | New native dependency, unproven on cheap phones                                       |

**Recommendation: use blur in exactly one place, not as the look of the app.**

- Glass only has a job where content scrolls underneath fixed controls. We have
  one such place: the bottom bar (and the fixed "Start viva" footer above it).
  Make that bar float and blur what passes under it, with a solid fill on
  Android 11 and older.
- Cards, sheets and buttons stay solid. Blur behind text lowers contrast, our
  students are often on low-cost phones in bright classrooms, and the brand
  rules already say no gradients and no glows.
- When the iPhone app is built, the same bar can switch to real Liquid Glass
  with a one-line platform check. Nothing we do now blocks that.

The app looks plain today for reasons that glass would not fix. Those are below.

## 2. What is wrong today

Seen on the emulator, most serious first.

1. **Home is a form, not a starting point.** Three stacked rows (Subject,
   Chapter, Topics), then about 40% of the screen empty, then a dimmed coral
   button. The first thing a student sees is a disabled button and three
   questions. Nothing shows what they did last time or what is waiting.
2. **Everything has the same weight.** Every row on every screen is the same
   bordered dark card. Nothing tells the eye where to go first.
3. **The coral is spent on the wrong things.** "Join a group" is a full-width
   coral button, the same as "Start viva". Coral is meant to be rare and to
   mean the student's own action of speaking.
4. **The bottom bar is generic.** Thin outline icons, no marker on the current
   tab apart from slightly brighter text. Settings takes a quarter of the bar
   although it is used rarely.
5. **"Your vivas" rows say almost nothing.** A title and a date. No subject, no
   length, no sign of how it went, so there is no reason to open one over
   another.
6. **The report is a wall of text.** The summary is one large paragraph, then a
   goal card, then more paragraphs. The outcome (the growth stages) has no
   visual form. Its back link says "Home" even when opened from "Your vivas".
7. **Buttons are placed without a rule.** On Groups the main button sits in the
   middle of the screen directly under the list; on Home and the report it is
   pinned to the bottom. Sheets stack "Save" over "Cancel" full width.
8. **Small roughness.** The name is shown as typed ("Hello, kaushal."), the
   sheet repeats its title as the field label, small capitals labels are used
   on almost every block, there is no press feedback beyond a slight fade, no
   haptics, and screens change without a transition that explains where you
   went.

To check while building: during this review a profile sheet opened on Settings
was photographed over "Your vivas". It may have been a mistimed test tap, but
sheets must close when the tab changes.

## 3. Principles the redesign follows

These are the standard sources for this kind of work; the plan applies them
rather than quoting them.

- **One main action per screen** (Krug, _Don't Make Me Think_). Each screen gets
  one filled button. Everything else is quieter.
- **Hierarchy from weight, colour and space before size and borders**
  (_Refactoring UI_). Fewer outlines; surfaces differ by tone; more space
  between groups than inside them.
- **Thumb reach** (Hoober's research on how phones are held; Fitts's law). Main
  actions sit in the bottom third. The top of the screen is for reading.
- **Fewer choices at a time** (Hick's law). Choosing a chapter becomes a short
  guided flow instead of three open questions on one page.
- **Show the state, give feedback** (Norman, _The Design of Everyday Things_;
  Nielsen's heuristics). Every press responds within 100 ms; every wait shows
  what is being waited for.
- **People remember the peak and the end** (Kahneman's peak-end rule). The end
  of a viva and the first look at the report get the most care.
- **Do what the platform does** (Jakob's law; Material Design 3). Android back
  gesture, ripple on press, a pill marker on the current tab, bottom sheets
  that drag.
- **Accessibility is not optional.** Contrast at least 4.5:1, touch targets at
  least 48 dp, works at 160% font size, works with TalkBack, honours "remove
  animations".

## 4. The design, part by part

### 4.1 Foundations (tokens and shared components)

| Area           | Today                                    | Proposed                                                                                                                              |
| -------------- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Surfaces       | One card colour plus a border everywhere | Three tones (page, raised, highest) and no border on cards; a border only on inputs                                                   |
| Corners        | 8, 12, 16                                | 12 (inputs), 20 (cards), 28 (sheets, hero), pill (buttons)                                                                            |
| Type           | 30, 24, 17, 16, 14, 12                   | Add a 36 display for the greeting and report title and a 20 sub-title; small-capitals labels only for metadata, not above every block |
| Coral          | Any main button                          | Only "Start viva", the student's dot in the orb, and the student's own words. Other main buttons are ink (light) or mist (dark)       |
| Buttons        | 5 variants, all full width               | Filled, tonal, text. Full width only for the one main action                                                                          |
| Press feedback | Fade to 85%                              | Android ripple, scale to 0.97, light haptic on main actions (`expo-haptics`)                                                          |
| Icons          | Feather outlines                         | An icon set with outline and filled pairs, filled for the current tab                                                                 |
| Motion         | None between screens                     | 200 to 300 ms; forward and back slide, sheets rise, lists fade in; all off when the phone asks for reduced motion                     |
| Loading        | Spinners                                 | Skeleton rows shaped like the content                                                                                                 |

### 4.2 Navigation

- Three tabs: **Home, Your vivas, Groups**. Settings moves behind the student's
  initial in a circle at the top right of Home (profile, appearance, sign out).
- The bar floats above the page with rounded corners, a pill behind the
  current tab's icon, and the single blur surface from section 1.
- Stay on Expo Router's JavaScript tabs with a custom bar. The native tabs give
  the stock Material bar but cannot float or blur.

### 4.3 Home

Top to bottom:

1. Greeting, with the name capitalised, and the initial circle at the right.
2. **From your teacher**, only when a set viva is waiting: one card per viva
   with the group name, the chapter and a "Start" button. This is the most
   urgent thing a student can have, so it goes first.
3. **Start a viva** hero card: the orb mark, one line of encouragement, and the
   coral button. The button is always enabled. Pressing it opens the chapter
   flow.
4. **Pick up again**: the last three chapters as one-tap cards that start the
   same chapter again.
5. A short "how you are growing" strip once there are at least two reports.

Chapter flow (full-height sheet, three steps with a progress marker):
subject as large tiles, then chapter as a searchable list, then topics as chips
with "Whole chapter" preselected, then "Start viva" in the footer. The last
subject used is remembered.

### 4.4 Live viva

- Keep the ink screen and the orb; make the orb larger and place it in the
  upper third. Captions take the middle. Controls sit at the bottom.
- One large round mute button in the centre, "End" smaller at the side with a
  confirmation, so the destructive action is not the easy one to hit.
- Time left as a thin ring around the orb instead of a text countdown, with the
  number shown only in the last minute.
- A short "getting your examiner ready" stage with the three checks (microphone,
  connection, examiner) ticking off, instead of a blank wait.
- At the end: a calm two-second closing moment ("Well done, that took
  courage"), then the report builds with skeletons.

### 4.5 Report

- Header: chapter, date, length.
- **Growth at a glance**: one row per concept with a four-step marker
  (starting, building, secure, extending). No numbers, no score.
- The next goal as the single highlighted card.
- The written summary after that, in 16 pt, with each concept opening to show
  its detail.
- Back link names the screen the student came from.

### 4.6 Your vivas

- Each row: chapter, subject and length, date, and a small four-step marker
  for the overall stage. Rows grouped by "This week", "Earlier".
- Delete moves from the three-dot button to a long press menu.
- Empty state with the orb mark and a "Start your first viva" button.

### 4.7 Groups

- Group cards show the teacher, the class and "1 viva waiting" when there is
  one.
- "Join a group" becomes a tonal button at the top right of the title row; the
  full-width button appears only in the empty state.

### 4.8 Sign-in and onboarding

- Sign-in on ink with the orb mark, Google first (once the backend allows it),
  then email.
- Onboarding asks one thing per screen with a progress marker and large tap
  targets for class and board, so the keyboard is needed only for name, phone
  and school.
- Microphone permission is asked on the first viva, after one screen that
  explains why.

### 4.9 Sheets and settings

- Sheets drag to close, have one title (no repeated label), and place "Cancel"
  as a text button beside a filled "Save".
- Settings becomes a profile page: initial, name, class at the top; then
  profile rows, appearance as a three-way switch, and sign out as a quiet red
  text row at the end.

## 5. What gets added to the project

| Package                   | Why                          | Note                                        |
| ------------------------- | ---------------------------- | ------------------------------------------- |
| `expo-blur`               | The one blurred bar          | Real blur on Android 12+, solid fill below  |
| `expo-haptics`            | Press feedback               | No permission needed                        |
| `react-native-reanimated` | Press, sheet and list motion | Standard with Expo; needs a new debug build |

Not adopted: `expo-glass-effect` (no effect on Android), `@expo/ui` Compose
components (they would bring Google's stock look instead of ours), native tabs
(cannot float or blur).

## 6. Order of work

Each phase ends with before and after screenshots in light and dark, the type
check, lint and tests passing, and one commit.

| Phase | Scope                                                                        |
| ----- | ---------------------------------------------------------------------------- |
| D1    | Tokens, text scale, button, card, list row, sheet, floating tab bar, haptics |
| D2    | Home and the chapter flow                                                    |
| D3    | Live viva and the closing moment                                             |
| D4    | Report and "Your vivas"                                                      |
| D5    | Groups, profile page, sheets                                                 |
| D6    | Sign-in and onboarding                                                       |
| D7    | Motion pass, TalkBack, 160% font, reduced motion, a slow-phone check         |

The voice engine files are not touched; only what is drawn around them.

## 7. Decisions needed

1. Glass limited to the floating bottom bar, as recommended, or wider use.
2. Settings out of the tab bar and behind the profile circle.
3. Coral reserved for "Start viva" only.
4. A new Jira ticket and branch for this work, stacked on the open pull
   request, or added to the same branch.

Sources: [Expo GlassEffect](https://docs.expo.dev/versions/v58.0.0/sdk/glass-effect/),
[Expo BlurView](https://docs.expo.dev/versions/v58.0.0/sdk/blur-view/),
[Expo Router native tabs](https://docs.expo.dev/router/advanced/native-tabs/),
[Expo UI](https://docs.expo.dev/versions/v58.0.0/sdk/ui/).
