# Review M2 round 1
Verdict: CHANGES_REQUESTED

Scope: ONB-2, ONB-4, PRIV-4 on `m2-permissions` (`git diff origin/main...HEAD`), plus the CLAUDE.md non-negotiables. The orchestrator's housekeeping commits (cc9a43d, 9a06d54, dadb7e7, 4a1219d, e738692, 5880a35) were glanced at: EAS project IDs and the `owner` field are public identifiers, not secrets; `PREFER_SETTINGS` in the sandbox `settings.gradle` only affects the practice app. Nothing to flag there.

## Requirement matrix
| ID | Status | Evidence (file:line / test) | Note |
|---|---|---|---|
| ONB-2 (a) Accessibility | ✅ | `PermissionProbe.kt:28-33,37-38` (exact package and class match via `PermissionLogic.isServiceInEnabledList`, plus `instance != null`); `checklist.ts:28-45`; Kotlin `PermissionLogicTest.findsServiceInEnabledList…`, `rejectsMissingOrLookalikeServices` | "Switched on but not bound" shows ✗ with a hint. Look-alike packages (`.sandbox`, `.evil`) are rejected. |
| ONB-2 (b) Restricted settings | ⚠️ | `PermissionLogic.kt:27-33`, `PermissionProbe.kt:67-78`, `copy.ts:19-29` | MUST-1: `MODE_DEFAULT` counts as "allowed". On Android 15+ that can show ✓ when the app is still blocked. The wording and the ⋮-menu tip (including "try Screen access once first") are good. |
| ONB-2 (c) Microphone | ✅ | `actions.ts:31-33`, `RECORD_AUDIO` in `withPhoneAgent.js:27`; `plugin.test.ts` | Falls back to App info after "Don't ask again". |
| ONB-2 (d) Notifications | ✅ | `PermissionProbe.kt:55-60`, `PermissionLogic.kt:51-53`, `actions.ts:35-43`; `PermissionLogicTest.notificationsNeedBoth…` | Checks both the Android 13+ runtime permission and the user's switch. |
| ONB-2 (e) Battery + OEM tips | ✅ | `PermissionProbe.kt:62-65,100-104`; `oem.ts` (Xiaomi/Redmi/POCO, Oppo/Realme, Vivo/iQOO, Samsung, OnePlus, other); `permissions.test.ts` (12 maker/brand pairs, fallback) | Brand is matched before manufacturer, so OnePlus phones that report "OPPO" get the right tips. `openComponent` catches not-found and not-exported errors and falls back to App info. The component names are best-effort until tried on real phones. |
| ONB-2 AC: real ✓/✗, re-check on resume | ✅ (except b) | `usePermissionStates.ts:12-25` (mount, `AppState` → active, `onServiceStateChanged`); e2e "buttons open the right Android screen, and the state is re-checked…" | Home also uses the live hook (`index.tsx`), so the banner updates on resume. |
| ONB-2 AC: no tasks until (a) is on | ✅ | `loop.ts:97-101` checks `isReady()` before step 1 and returns PERMISSION_MISSING with no screen read and no AI call; `native/agent.ts:46` → `isServiceEnabled()` (Settings AND bound); native actions also refuse (M0); `gate.ts` keeps home closed during setup; tests: harness "no task starts while Accessibility is off", `permissions.test.ts` "the agent loop itself refuses…" | The check fails open for devices without `isReady` (SHOULD-1). |
| ONB-2 AC: reachable later from Settings | ✅ | `settings.tsx` "Phone and display" card; e2e "reachable later from Settings" | |
| ONB-4 three safe samples (U1, U6, U4) | ✅ | `samples.ts`, `tutorial.tsx`; `onboarding.test.ts` (order U1/U6/U4, risky-word regex incl. Hindi); e2e "Try this fills the box" | All three are safe: a video search, an alarm, and reading email. The tutorial says "nothing is sent", which is not quite right for U4 (SHOULD-2). |
| PRIV-4 large text | ✅ | `theme.ts:66-97` (×1.3 on every font, 60 dp buttons), header font in `_layout.tsx`; unit + e2e | Every screen uses `useTheme()` (grep: no direct `ui`/`colors` imports remain). |
| PRIV-4 high contrast | ✅ | `theme.ts:48-59`; unit test checks text, muted, onPrimary, ok and bad at ≥ 7:1 | Verified independently: link/primary `#0b3d91` on white = 10.0, ok = 8.1, bad = 7.9. The claim holds. |
| PRIV-4 voice-first home | ✅ | `index.tsx` (mic first, bigger); e2e | The mic is a placeholder until CMD-2 (M6), and the default is open in QUESTIONS 5. The PRD asks only for the layout, so this is acceptable. |

## MUST fix (blocks PASS)
1. **[ONB-2 (b)] `MODE_DEFAULT` is treated as "restricted settings allowed".** Where: `modules/seedha-agent/android/src/main/java/dev/balraj/phoneagent/core/permissions/PermissionLogic.kt:31`, and the test that locks this in at `PermissionLogicTest.kt:24`. Why it matters: on Android 15+, Enhanced Confirmation Mode reads this AppOp. `MODE_ALLOWED` there means trusted and `MODE_ERRORED`/`MODE_IGNORED` mean guarded. `MODE_DEFAULT` means "decide from the install source", and for an APK opened from a browser download link (our only channel) that result is *guarded*. On Android 13–14 the op is set explicitly at install time, so `MODE_DEFAULT` should not occur there. Mapping it to "allowed" can therefore show **✓ Done** for the one step that actually unblocks Screen access on the owner's Pixel 8. That breaks the AC "detects each permission's real state". A false ✓ is worse than "?", because it sends the user to a toggle Android will refuse. DECISIONS already marks this behaviour as unverified. What done looks like:
   - For `sdkInt >= 35`, `MODE_DEFAULT` maps to `"unknown"`, or to `"restricted"` when `getInstallSourceInfo(...)` shows the installer is not an app store. The ✓ should come only from `MODE_ALLOWED`, or from Accessibility being on.
   - Kotlin tests cover `(35, MODE_DEFAULT)` and `(36, MODE_DEFAULT)`. Android 13/14 behaviour stays unchanged.
   - `docs/qa/PHONE-CHECKLIST.md` step 17/18 adds an explicit check: "on a fresh install, before you allow anything, the restricted-settings card shows ✗ or ?, not ✓". The next build then verifies it.
   - The DECISIONS entry is updated.

## SHOULD fix (doesn't block)
1. **[ONB-2] Make the readiness check fail closed.** `isReady` is optional in `src/agent/device.ts:34`, and `loop.ts:99` treats a missing method as ready. The native device does implement it today. Still, a future device wrapper that forgets to delegate it (as `withScreenTap` had to, `demo.ts:43`) would silently remove the block. Make `isReady` required, and let the simulator return `accessibilityOn`.
2. **[ONB-4] Tutorial copy** at `src/app/tutorial.tsx:34` says "nothing is sent". For "What's in my email?" the inbox text *is* sent to the user's AI provider. Say "no messages are sent, nothing is deleted or bought" so it does not contradict the consent screen (ONB-3).
3. **[PRIV-4, normal theme]** The default theme fails WCAG AA (4.5:1) in places. White button text and links on `brand.primaryColor` `#208AEF` measure 3.53:1 (`theme.ts:36`). Red `bad` `#d93025` on the card background `#f1f3f4` measures 4.29:1, which affects the "✗ Not yet" badges in `permissions.tsx:83`. High contrast is the PRIV-4 deliverable, so this does not block, but the default should reach AA. Darken the primary to about `#1a6fd1` or darker, and `bad` to about `#c5221f`. Extend the existing "normal theme meets AA" test to cover onPrimary/primary and bad/card.
4. **[CLAUDE.md, [ota] tags]** Commits c060d3f, 0667338, 21d669d and 8ef1434 are tagged `[ota]`, but the JS calls `getPermissionStates` and the openers, which exist only in the new native build (b958fe4 `[native]`). The fingerprint runtime version (UPD-3) prevents a bad pairing, so this is safe. The milestone summary and PR should still say plainly that M2 as a whole needs a new APK. STATUS already does.
5. **[Docs]** The column header in `docs/architecture/testing.md:6` still reads "M0 count" while the rows show M2 numbers.
6. **[ONB-2 (e)]** `isIgnoringBatteryOptimizations` does not see OEM-only restrictions (MIUI Autostart, Samsung "Deep sleeping apps"), so the Battery card can show ✓ while the maker still kills the app. Add a one-line note under the ✓ on non-`other` families, for example "Also check the extra steps below".

## Questions for the owner (product decisions only)
- None new. QUESTIONS 5 (should voice-first be on by default once voice works?) is still open and does not block M2.

## Commands run and results
| Command | Result |
|---|---|
| `npx tsc --noEmit` | exit 0 |
| `npm run lint` | exit 0, 0 warnings |
| `npm test` | 17 suites, 165 tests passed |
| `npm run test:web` | 35 passed (Playwright, 1.1 min) |
| `cd android && ANDROID_HOME=/opt/android-sdk ./gradlew :seedha-agent:testDebugUnitTest --rerun --offline` | exit 0. 25 tests: PermissionLogicTest 6, ScreenCompactorTest 11, GuardsAndDebugTest 5, StopSignalTest 3; 0 failures |
| Secret/brand grep on added lines (`sk-…`, `AIza…`, JWTs, `service_role`, hard-coded "Seedha"/"Kar De") | none found; all names come from `brand.displayName` |
| Contrast spot-check (WCAG formula, node) | HC pairs ≥ 7.87:1; normal primary/white 3.53:1, bad/card 4.29:1 (SHOULD-3) |

Test quality: the tests assert real behaviour. The loop-refusal test proves there was no screen read and no AI call. The e2e tests drive the real state through the mock and fire `visibilitychange` to imitate coming back from Settings. One gap: Kotlin `PermissionProbe` (the Android-facing half) has no Robolectric test, so the AppOps, notification and battery readings are verified only on the phone. That is acceptable given the phone checklist steps 17–25.
