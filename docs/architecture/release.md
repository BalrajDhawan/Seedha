# Release: builds, over-the-air updates, versions, signing

**In short:** An installed app = an APK (the Android part, built by Expo's EAS servers) plus a JavaScript
bundle. The bundle can be replaced over the air (expo-updates, EAS Update), on two channels: **beta** (the
preview APKs testers have) and **production**. Each APK has a *runtime version* that is a checksum of
everything native, so an over-the-air update can only reach APKs it fits. The app decides in JavaScript when
to check and when to switch, so it never restarts in the middle of a task. A server setting can ask people
with old APKs to update (banner) or require it (blocking screen). Step-by-step for the owner: `../RELEASE.md`.

Diagram: [`../diagrams/release-flow.drawio`](../diagrams/release-flow.drawio) ([png](../diagrams/release-flow.png)).

## Build profiles and channels (`eas.json`, `app.config.ts`)
| Profile | Output | Channel | Debug tools | Used for |
|---|---|---|---|---|
| `development` | dev-client APK | `development` (unused: the dev client loads JS from the computer) | on | local development |
| `preview` | APK, internal distribution | **beta** | on | phone checkpoints, beta testers |
| `production` | AAB | **production** | off | a future store release |
| `production-apk` | APK, internal | **production** (extends `production`) | off | direct-download release |

`app.config.ts` reads the profile from `EAS_BUILD_PROFILE` (EAS build servers) or `APP_VARIANT` (local
commands; `scripts/publish-update.sh` sets it for `eas update`). With neither it is `production` (fails closed).

## Versions
- `NATIVE_BUILD` → Android `versionCode`: +1 for every installable build, never down. The update gate (UPD-2) compares remote config `min_native_version` / `recommended_native_version` with it; the app reads the installed value from the APK (`expo-application` `nativeBuildVersion`), not from the bundle, so an over-the-air update cannot change it. Build 1 = all APKs up to the M5 checkpoint build; build 2 = the next one.
- `APP_VERSION` → `versionName` (`0.<milestone>.<fix>`, now `0.9.0` — the combined M6–M9 build 2).
- Neither is part of the fingerprint (Expo skips versions), so bumping them alone does not cut phones off.

## Runtime version = native fingerprint (UPD-3)
`runtimeVersion: { policy: 'fingerprint' }`. `@expo/fingerprint` hashes: native code (`modules/seedha-agent/android`, minus its JVM tests — `.fingerprintignore`), every autolinked native package and its version, the config plugins (incl. `src/brand.ts`, which `app.config.ts` reads), the resolved app config (incl. `extra`, so **preview and production builds have different runtime versions** and an update made for one never reaches the other), icons and splash. Skipped (`fingerprint.config.js`): versions, `eas.json`, `.easignore`, autolinking paths, `.gitignore` and **ordinary** npm scripts (`lint`, `test`, …) — none of them change the APK. **Install and build hooks still count** (review M8-round1 MUST-2): EAS Build runs `preinstall` / `install` / `postinstall` / `prepare` / `prepublish` and `eas-build-*` before prebuild and Gradle, so `fingerprint.config.js` adds their text, and every repository file they name, back as extra sources (`packageJson:lifecycleHooks`). Adding or changing one is `[native]`. (A hook that downloads something from the internet cannot be fingerprinted — don't add such hooks.)

- `npm run fingerprint:against <ref>` — does this branch change the fingerprint compared with `<ref>`? (Same `package-lock.json` → checks `<ref>` out in a temporary git worktree reusing `node_modules`; different lock file → reported as a dependency change.)
- `npm run fingerprint:check` — compares with `native-fingerprint.json`, the fingerprint recorded when the last native build was cut (`npm run fingerprint:record`). `scripts/publish-update.sh` refuses to publish when it differs.
- Commit tags follow from it: a commit that changes the fingerprint is `[native]`; one that does not is `[ota]` (a JS commit that *calls* a new native function is still `[ota]` but says which native build it needs).
- Tests: `tests/unit/updates.test.ts` checks the policy for every profile, the updates URL, the channels and the fingerprint settings.

## Over-the-air updates (UPD-1)
`expo-updates` with `url = https://u.expo.dev/<EAS project id>`, `checkAutomatically: ON_ERROR_RECOVERY` (the
native side checks by itself only to recover from an update that crashes at start-up) and
`fallbackToCacheTimeout: 0` (start-up never waits for the network). Everything else is in JS
(`src/updates/controller.ts`, details in `app.md`):

1. Check + download in the background: 5 s after launch, when the app comes to the front (≤ every 30 min), or Settings → "Check for updates". Never while busy (`src/agent/busy.ts`).
2. Normal update → used at the next launch (expo-updates launches the newest downloaded update for this runtime). Settings offers "Restart now".
3. Critical update (remote config `critical_updates.<channel>` = ISO time; an update published at/after it is critical for older running code) → wait until no task runs and the app is on screen → 3-second notice → re-check busy and on-screen → `reloadAsync()`. Besides tasks, a restart is also held while the user is giving a command (mic listening, "Heard: … [Start]", unsent text in the command box — `beginHold` in `src/agent/busy.ts`); holds do not stop checks. A marker that arrives after the download re-evaluates the waiting update.
4. Roll backs (`eas update:rollback`) are delivered the same way; critical if the marker is set.

What an over-the-air update can and cannot do: it replaces JavaScript and assets (screens, prompts, JS safety
rules, wording). It cannot change native code — the native safety guards (SAFE-1…6 in Kotlin) stay as built
into the APK, so a bad bundle cannot switch them off.

## Native update gate (UPD-2)
`src/updates/nativeGate.ts` + `src/backend/gate.ts`: installed build < `min_native_version` → every route goes
to `/update-needed` except legal pages, the dev Debug screen and (signed in) delete-account; export is on the
screen itself. Installed build < `recommended_native_version` → dismissible home banner. Fail-safe: unknown
build number (web, tests), development builds, and the built-in defaults (1 / 1 when remote config never
arrived) never block; the last fetched config is cached, so a phone offline keeps the server's last word.
The download link is remote config `update_download_url` or `brand.releasesUrl`. The remote link is accepted only inside `brand.officialDownloadPrefixes` (exact host + path prefix: this repository's GitHub releases, this project's Expo build pages), as plain printable ASCII https without user-info, port, punycode, `%`-encoding, backslashes or `.` / `..` / empty segments; anything else falls back to `brand.releasesUrl` (review M8-round1 MUST-1). Adding an official place needs an app update.

## Signing (owner's decision; OSS-4 in M9)
The upload / signing key never enters the repository (`.gitignore`: `*.keystore`, `*.jks`); EAS-managed
credentials or the owner's own key. Each release publishes the APK's SHA-256 and the signing certificate
fingerprint (`../RELEASE.md` section 6); the About screen shows the certificate fingerprint (M9). The
`app_versions` table can record each release (version, build number, channel, download URL, SHA-256).
Over-the-air updates are not code-signed yet (expo-updates code signing needs a certificate in the build and
a private key at publish time — an owner decision, HUMAN-TODO 21).
