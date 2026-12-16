# Review M2 round 2
Verdict: PASS

Scope: commits 7a8328c, b2d6fd9, 11219e0 and 5367a20 on `m2-permissions` (`git diff dbb16b5..HEAD`), checked against `docs/review/M2-round1.md`. The round-1 requirement rows that these commits do not touch still stand as written in round 1.

## Requirement matrix
| ID | Status | Evidence (file:line / test) | Note |
|---|---|---|---|
| ONB-2 (a) Accessibility | ✅ | unchanged from round 1 | |
| ONB-2 (b) Restricted settings | ✅ | `PermissionLogic.kt` `restrictedSettingsState` (✓ only for `MODE_ALLOWED`, or Accessibility already on; `MODE_DEFAULT` on SDK ≥ 35 gives "restricted" for non-store installs and "unknown" otherwise); `PermissionProbe.kt` `installedFromStore` (API 30+, lookup failure → null → "unknown"); Kotlin `modeDefaultOnAndroid15PlusIsNeverShownAsAllowed` (SDK 35 and 36), `installSourceClassification`; PHONE-CHECKLIST step 17 "never ✓ on a fresh install" (P1) | Android 13–14 behaviour is unchanged and tested (33 and 34 with `MODE_DEFAULT` → allowed). A blank installer counts as sideloaded, which is correct for `adb` and file-manager installs. |
| ONB-2 (c)(d) Microphone, notifications | ✅ | unchanged | |
| ONB-2 (e) Battery + OEM tips | ✅ | `permissions.tsx` `perm-battery-oem-note`; e2e "battery ✓ on a Samsung still points to the phone-maker steps; not on a Pixel" | |
| ONB-2 AC: no tasks until (a) is on | ✅ | `device.ts:35` `isReady()` is now required; `loop.ts:99` has no optional check; `demo.ts:43` delegates; unit test "device wrappers pass the readiness check through" | Fails closed: a wrapper that drops `isReady` now fails to compile. |
| ONB-4 three safe samples | ✅ | `tutorial.tsx:35` "no messages are sent, and nothing is deleted or bought" | This now matches what the consent screen says. |
| PRIV-4 large text / high contrast | ✅ | unchanged | |
| PRIV-4 normal theme contrast | ✅ | `theme.ts` `NORMAL_PRIMARY #1967d2`, `bad #c5221f`; `onboarding.test.ts` checks every text/status colour against both backgrounds, plus the button text | Measured independently: white on `#1967d2` = 5.37, `#1967d2` on card = 4.82, `#c5221f` on card = 5.21, `ok` on card = 4.51 (just over the line). The brand colour stays only on the icon and splash (`app.config.ts:55`). |
| PRIV-4 voice-first (QUESTIONS 5) | ✅ | `src/ui/PrefSwitch.tsx` is shared by `display.tsx` and `tutorial.tsx` (same `voiceFirst` key, so it is the same setting); default stays `false` (`DEFAULT_PREFS`); e2e "offers the voice-first home as an option during setup, off by default" (checks it shows On in Settings afterwards) and "skipping the option keeps the text-first home" | See Questions: the answer in QUESTIONS 5 did not come from the owner. |

## Round 1 items
| Round 1 item | Status |
|---|---|
| MUST-1 MODE_DEFAULT false ✓ (ONB-2 b) | Fixed: logic, tests, phone check and DECISIONS entry all present |
| SHOULD-1 fail-closed `isReady` | Fixed |
| SHOULD-2 tutorial wording | Fixed |
| SHOULD-3 normal-theme AA contrast | Fixed and unit-tested |
| SHOULD-4 `[ota]`/native note | Addressed: STATUS still says M2 needs a new APK; the native commit 7a8328c is tagged `[native]` |
| SHOULD-5 testing.md header | Fixed: counts now 133 + 33 / 38 / 27, which match my runs |
| SHOULD-6 battery OEM note | Fixed, with an e2e test |

## MUST fix (blocks PASS)
None.

## SHOULD fix (doesn't block)
1. **[ONB-2 b] Store-installer list.** `PermissionLogic.STORE_INSTALLERS` affects only the "restricted" vs "?" choice; neither can show a false ✓, so it is low risk. Even so, add a comment that the list only picks between those two states, so a later edit does not treat it as a trust list.
2. **[ONB-2 b] No Android-side test for the probe.** `PermissionProbe.installedFromStore` and `restrictedOpMode` have no Robolectric test. The PHONE-CHECKLIST step 17 P1 check is the safety net. Report the result at the next phone checkpoint.

## Questions for the owner (product decisions only)
- **QUESTIONS 5**: the answer ("voice-first off by default, also after M6; offered during setup") was written "by the session watcher on the owner's behalf", not by the owner. The resulting behaviour is the safe default, and the PRD does not set a default, so this does not block M2. Please confirm or change it yourself before M6 ships voice.

## Commands run and results
| Command | Result |
|---|---|
| `npx tsc --noEmit` | exit 0 |
| `npm run lint` | exit 0, 0 warnings |
| `npm test` | 17 suites, 166 tests passed |
| `npm run test:web` | 38 passed (1.3 min); the proxy rejections in the log are for the fake backend host and Chrome's updater, which is expected |
| `cd android && ANDROID_HOME=/opt/android-sdk ./gradlew :seedha-agent:testDebugUnitTest --rerun --offline` | exit 0. 27 tests: PermissionLogicTest 8, ScreenCompactorTest 11, GuardsAndDebugTest 5, StopSignalTest 3; 0 failures |
| Contrast spot-check (WCAG formula, node) | values as in the matrix |
