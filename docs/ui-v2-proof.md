# UI v2 proof (phase 6)

Results of phase 6 of [ui-v2-plan.md](ui-v2-plan.md), measured on 8 December 2026 (AMBRACE-108).

## What it ran on

| Device                           | What it is                                                  | Build                                                 |
| -------------------------------- | ----------------------------------------------------------- | ----------------------------------------------------- |
| Samsung SM-E476B (a real phone)  | Android 17, about 5.5 GB memory, 1080 x 2340, 120 Hz screen | Release build of `Ambrace-94-ui-v2`, arm64, dev API   |
| Android emulator `ambrace_pixel` | Android 16, 1080 x 2400                                     | Debug build with Metro (looks only, no speed numbers) |

The plan's targets are written for a 2020 phone with Android 10 and 3 GB of memory. The Samsung is newer and has more memory, so its speed numbers are easier than the target. **No 2020-class phone has been measured yet.**

## Against the section 8 targets

| Target                                        | Result on the Samsung                                                                                                                                                                                                                                     | Verdict                    |
| --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------- |
| Cold start to the greet animation under 2.5 s | 513 to 633 ms to the first frame over five cold starts (the old build: 584 to 816 ms over four)                                                                                                                                                           | Met on this phone          |
| Home at 55 frames a second or better          | Home draws no frames while it is still, so nothing runs in the background                                                                                                                                                                                 | Met on this phone          |
| Sidebar at 55 frames a second or better       | Opening 78 to 92, closing about 105, scrolling the list 93 frames a second; 1 to 3 slow frames in each open/close                                                                                                                                         | Met on this phone          |
| A full 5-minute viva with no audio gaps       | Two shorter vivas ran, 1 minute and 3 minutes 13 seconds. Neither reconnected, logged an error or crashed, the phone logged no audio underruns, and the speaker stream ran unbroken (175.3 s of audio in 175.4 s). The app's own gap counter was not read | Looks good, not proven     |
| Install size up by no more than 4 MB          | Up 6.5 MB for one processor type (35.7 MB to 42.2 MB); the download grows by about 2.2 MB                                                                                                                                                                 | **Missed** on install size |

Where the extra 6.5 MB comes from: `libreanimated` 1.6 MB, `libworklets` 1.2 MB, the JavaScript bundle 1.3 MB, `react-native-svg` 0.7 MB, the app's own generated native code 0.8 MB, gesture handler 0.4 MB, the rest small. All of it arrived with the libraries added in phase 0. The comparison is between `Ambrace-Dev-0.1.0.apk` (built 7 December, before UI v2) and the release build of this branch, counting only the arm64 libraries and the shared files of each. Native libraries are stored uncompressed in the APK, which is why the install grows more than the download.

How the numbers were taken:

- Cold start: `adb shell am force-stop`, then `adb shell am start -W`, reading `TotalTime`.
- Frame rate: `adb shell dumpsys gfxinfo <package> framestats`, counting frames between the first and last `IntendedVsync` of one animation. A gap over 18.2 ms counts as a slow frame.
- Size: the compressed size of each file inside the two APKs.

## Looks and access checks

| Check                         | Where                | Result                                                                                                                                                      |
| ----------------------------- | -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Every screen opens            | Samsung, dark        | Launch mark, Home, sidebar, chapter picker, report, group, profile, join. The Continue key rides above the keyboard                                         |
| Text at 160%                  | Emulator             | Home, sidebar, profile, join, report, group, sign-in, sign-up, onboarding, crash and the gallery forms all read without clipping, after the two fixes below |
| Lite tier                     | Emulator, light      | Home, sidebar, profile, join and the gallery look right with flat keys and no blur                                                                          |
| Reduced motion                | Emulator             | With all three animation scales at 0 the app starts and Home, the sidebar, the picker, the language menu, report and group open in their final state        |
| Screen-reader names           | Emulator and Samsung | Every tappable item on Home, sidebar, picker, language menu, report, group, profile, join and the gallery has a name                                        |
| Touch targets of 44dp or more | Emulator and Samsung | All pass. The only items flagged were list rows half hidden by the edge of a scrolling list                                                                 |

Two fixes came out of the 160% pass, both on Home:

- The line under the dial ("English is set. Choose a chapter from the keys below.") was cut off. It and the title above it now stop growing at 130%, like the rest of Home, which never scrolls.
- "After chapter" on the Topic key touched the key's edge. The three keys now grow with their text instead of holding a fixed height.

## Still open

- A 2020-class phone (Android 10, 3 GB): every screen, cold start and frame rate.
- A viva of the full 5 minutes, and the app's own `playbackUnderruns` and dropped-packet counts for it. A release build sends those only to PostHog (the voice summary line is logged in debug builds only), so they have to be read there.
- TalkBack by hand. The check here read the names a screen reader would speak; nobody has swiped through the app with TalkBack on.
- Install size is 2.5 MB over the target. Either accept it or find the saving (the animation library is the largest part).
- Not looked at in the lite tier or at 160%: the live viva screen, the phone prompt, the email-code steps of sign-up and reset, and onboarding's later steps.
- At 160% the sign-in footer ("New to Ambrace? Create an account") fits with no room to spare.

## Building a release on Windows

Two things stopped `gradlew assembleRelease` on this machine:

- Building all four processor types next to a running emulator ran the compiler out of memory. `-PreactNativeArchitectures=arm64-v8a --max-workers=2` builds only what a phone needs.
- One generated folder under `android/app/.cxx/RelWithDebInfo` came to 270 characters, over Windows' limit of 260. Pointing the app's native build folder at a short path fixes it, with a Gradle init script passed by `-I`:

```groovy
allprojects {
    plugins.withId('com.android.application') {
        android.externalNativeBuild.cmake.buildStagingDirectory = new File('D:/b')
    }
}
```
