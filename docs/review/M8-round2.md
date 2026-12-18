# Review M8 round 2
Verdict: PASS

Branch `m8-updates-release` @ eae6597 (round-2 code at 90d7584; two later commits only touch docs: QUESTIONS 24 answered, DECISIONS entry). This round checks every item in `M8-round1.md`.

## Requirement matrix
| ID | Status | Evidence (file:line / test) | Note |
|---|---|---|---|
| UPD-1 | ✅ Met | `src/updates/controller.ts` (`held()`, foreground re-check after the notice, `elapsed < 0` counts as due, `restartNow` → `'ok'/'busy'/'failed'/'none'`); `src/agent/busy.ts` (`beginHold` / `isRestartHeld`; idle only when count and holds are both 0); `src/app/index.tsx:271-272` (hold while the mic is listening, "Heard: … [Start]" shows, or the box has unsent text); `tests/unit/updates.test.ts` (holds, SHOULD-1..4 cases) | A hold only stops the restart. Update checks still run. A restart that has to wait is still used at the next launch. QUESTIONS 24 was answered by the owner: keep the automatic 3-second restart with these safeguards. |
| UPD-2 | ✅ Met | `src/config/remoteConfig.ts:104-117` `isOfficialDownloadUrl`; `src/brand.ts` `officialDownloadPrefixes` = exactly `github.com` + `/BalrajDhawan/Seedha/releases` and `expo.dev` + `/accounts/balrajdhawan/projects/phone-agent/builds` (QUESTIONS 23, answered by the user); cached config is re-checked by `sanitizeConfig` (`remoteConfig.ts:204`); unit test "MUST-1" plus the web test | See the attack table below. |
| UPD-3 | ✅ Met | `fingerprint.config.js` `extraSources` (hook text plus the repo files it names); `scripts/fingerprint.mjs` skips sources that have no hash; RELEASE.md §1 rows for hooks and ordinary scripts; §5 runtime check | Checked with the real resolver (below). `@expo/fingerprint` gives the same result as `expo-updates runtimeversion:resolve`: preview `d0dee688…`, production `5766d9d7…`. |
| CF-48 | ✅ Met | unchanged since round 1 | |

## Round-1 items
- **MUST-1, fixed.** I attacked the validator using the shipped logic:

  | Input | Result |
  |---|---|
  | `github.com/BalrajDhawan/Seedha/releases`, `…/releases/download/v1/app.apk`, `GITHUB.com/…/releases/latest`, the expo.dev builds path `/builds/<id>`, and `?x#y` suffixes | accepted |
  | `github.com.` (trailing dot) | rejected |
  | `/releases-evil`, `/buildsX` | rejected |
  | `//` and `/./` | rejected |
  | `%2e%2e` | rejected |
  | `github.com@evil.io`, `\@` | rejected |
  | `:443` | rejected |
  | `[::1]`, IPv4 address hosts | rejected |
  | Cyrillic `і` look-alike, `xn--` hosts | rejected |
  | `github.com.evil.io` | rejected |
  | `http:`, `javascript:` | rejected |
  | longer than 500 characters | rejected |
  | anything rejected | falls back to `brand.releasesUrl` |

  Path case matters, so a wrong-case path is rejected; that only ever refuses, never lets something through. A query such as `?next=https://evil` is accepted, but GitHub releases and expo.dev build pages don't redirect on query parameters, so I accept that.
- **MUST-2, fixed.** I ran the real resolver in a scratch worktree. Base hash `d0dee688`:

  | Change | Hash |
  |---|---|
  | ordinary script added | unchanged |
  | `postinstall` added | changed (`2fcf2f7d`) |
  | that hook's file created | changed again (`8c598bae`) |
  | that hook's file edited | changed again (`25031ae0`) |
  | `eas-build-post-install` added | changed |
  | `prepare` added | changed |
  | everything restored | back to `d0dee688` |

  Other ways native code can change:
  - `patch-package` patches: covered by Expo's PatchPackage source.
  - `app.plugin.js`: hashed as a config plugin.
  - `.npmrc` / `npm_config_*`: they don't change native code beyond what `package-lock.json` already pins.

  Still missed: `eas.json` fields (see SHOULD-1).
- **SHOULD-1 to SHOULD-6, all done.** SHOULD-1: holds. SHOULD-2: the foreground re-check after the notice. SHOULD-3: a clock that goes backwards counts as due. SHOULD-4: separate `busy` and `failed` messages. SHOULD-5: the SQL test prints "m8 updates: all checks passed". SHOULD-6: RELEASE.md §5 runtime check before publishing.

## MUST fix (blocks PASS)
None.

## SHOULD fix (doesn't block)
1. [UPD-3] `eas.json` is still skipped (Expo default `EasJson`). Adding `build.*.prebuildCommand`, `android.gradleCommand` or `android.buildType` would change the APK without changing the fingerprint. I confirmed `prebuildCommand` leaves the hash at `d0dee688`. None of these fields exist today. Add a RELEASE.md §1 row ("those eas.json fields = [native]"), or a unit test that fails if they appear.
2. [UPD-3] `hookFiles` only picks up files a hook names directly. Files those scripts `require` and named directories aren't hashed. The fingerprint.config.js comment should say so, so that a hook script that loads helpers is tagged `[native]` by hand.
3. [UPD-1] A command left unsent in the box holds a critical restart for as long as the app stays open. That's the intended trade-off (the update still applies at the next launch). Mention it in RELEASE.md's critical-update paragraph so the owner knows a phone can stay on the old code until the app is reopened.

## Questions for the owner (product decisions only)
None. QUESTIONS 23 and 24 are answered.

## Commands run and results
- `npx tsc --noEmit`: pass. `npm run lint`: pass.
- `npm test` (GEMINI_API_KEY set): exit 0. 34 suites, **1,764 passed**.
- `npm run test:web`: **80/80 passed**.
- `npm run test:db`: exit 0. All SQL test files passed, including "m8 updates: all checks passed".
- `./gradlew :seedha-agent:testDebugUnitTest --rerun-tasks`: BUILD SUCCESSFUL, **87/87**.
- `npm run fingerprint:check`: no record yet (expected until build 2 is cut).
- `fingerprint.mjs against HEAD`: SAME. `against 30051f6`: DIFFERENT, caused by `contents:packageJson:lifecycleHooks` and `file:src/brand.ts`. That is correct: round 2 is `[native]`, and so is build 2.
- `expo-updates runtimeversion:resolve` equals `@expo/fingerprint` for both profiles.
- No EAS builds or `eas update` were run.
