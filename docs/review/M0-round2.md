# Review M0 round 2
Verdict: PASS

Branch `claude/compassionate-cori-r3wwlb`, commits `8744f8b..fb6cb69`. I checked every round-1 item in the code, not in the hand-off. Accepted blockers (no EAS build, no Supabase project, no phone run, so the AGT-9 decision is still pending) still apply and don't block.

## Round-1 items
| Item | Status | Evidence |
|---|---|---|
| MUST-1 debug gate fails closed | ✅ | `app.config.ts:16-17`: `EAS_BUILD_PROFILE \|\| APP_VARIANT \|\| 'production'`, debug only for `development`/`preview` (an unknown profile such as `production-apk` or `staging` gets OFF). `src/config/build.ts` defaults to `production`. `package.json` start/android/web/prebuild and Playwright `webServer` set `APP_VARIANT=development`. Tests: `tests/unit/appConfig.test.ts` (no env, unknown profile, explicit dev). Verified independently: `env -u APP_VARIANT -u EAS_BUILD_PROFILE npx expo config` gives `{"buildProfile":"production","debugTools":false}`. |
| MUST-2 untrusted wrapper escaping | ✅ | `src/agent/screen.ts` `escapeUntrusted` (`&` first, then `<` and `>`) is applied to text/desc/id/cls/flags, and `escapeAttr` to `pkg`. Test `tests/unit/screen.test.ts` "screen text cannot close or forge the untrusted wrapper": one open tag, one close tag, 4 lines, no `SYSTEM` line. See SHOULD-2 for a remaining gap that stays inside the wrapper. |
| SHOULD-1 STOP wakes waits | ✅ | `StopSignal.kt` (flag plus a deferred). `AgentRuntime.requestStop()` wakes `changeWaiter` through `wakeWaiters()`. Native `sleep` and `NativeLoopTest` use `stop.sleep`. In JS, `loop.ts` races `waitForChange` and the AI call against `stopped`. Tests: `StopSignalTest` (3, including waking a 10 s sleep in < 1 s), `scripted.test.ts` (wait woken by STOP), mock `sleep` woken by STOP. |
| SHOULD-2 AI cancel + typed errors | ✅ | `CompleteInput.signal`; the loop aborts its `AbortController` on `onStopRequested` (native `onStop` event) and also races, so a provider that ignores the signal still can't delay STOP. `providerErrorCategory` handles provider errors. Tests: abort seen by provider, deaf provider still cancelled, 4 error mappings. |
| SHOULD-3 setup script header | ✅ | `scripts/cloud-setup.sh` header now points to HUMAN-TODO item 4. |
| SHOULD-4 unused brand field | ✅ | `sandboxDisplayName` removed. |
| SHOULD-5 orphan notification | ✅ | `AgentForegroundService`: static `running` + per-instance `inForeground`. A late `ACTION_UPDATE` calls `stopSelf()` without posting. `update()` does nothing when not running. |
| SHOULD-6 notification icon | ✅ | `res/drawable/phone_agent_notification.xml` (white vector), `R.drawable` (checked at compile time). |
| SHOULD-7 recorder off in production | ✅ | `AgentRuntime.recordingEnabled` defaults to false, and disabling clears the buffer. `src/native/agent.ts` calls `setRecordingEnabled(buildInfo.debugTools)` at import, and `buildInfo.debugTools` is now fail-closed. `NativeLoopTest` reads through the service directly and never records. |

## Requirement matrix
| ID | Status | Evidence (file:line / test) | Note |
|---|---|---|---|
| AGT-9 | ⚠️ Partial (accepted: needs phone) | `src/debug/agt9.ts`, `NativeLoopTest.kt` (now `stop.sleep`), `LoopSurvivalTracker.kt`, `agt9Store.ts`; `tests/unit/agt9.test.ts` | No regression: STOP still ends both loops with `completed=false`. The decision is recorded as pending in DECISIONS.md. |
| AGT-1 | ➖ groundwork OK | `AgentAccessibilityService.kt` | `waitForChange` now returns false on STOP. |
| AGT-2 | ➖ groundwork OK | `src/agent/loop.ts` | Typed provider errors added. |
| AGT-3 | ➖ groundwork OK | `AgentForegroundService.kt` | |
| AGT-4 | ➖ groundwork OK | `StopSignal.kt`, `AgentRuntime.kt`, `loop.ts` race/abort | The 1 s target is now plausible; the phone run (CP1 step 9) proves it. |
| AGT-5 | ➖ groundwork OK | `ScreenCompactor.kt` | Unchanged. |
| AGT-8 | ➖ groundwork OK | `src/agent/screen.ts` | MUST-2 fixed. Minor gap in SHOULD-2. |
| SAFE-4 | ➖ groundwork OK | `ActionGuard.kt` | Unchanged. |
| M0 supporting items (setup, app, module, sandbox, harness, debug, EAS, checklist, docs) | ✅ | as round 1 | `native-module.md`, `agent.md`, `folder-map.md`, `testing.md`, `agent-loop.drawio`/png, DECISIONS, STATUS and TRACEABILITY were all updated and match the code. |

## MUST fix (blocks PASS)
None.

## SHOULD fix (doesn't block)
1. **[AGT-4] `StopSignal` race.** In `StopSignal.kt`, `request()` isn't `@Synchronized`, but `clear()` is. Suppose `clear()` runs between `flag.set(true)` and `signal.complete(Unit)` in `request()`. Then the flag ends up false while the deferred is completed, and every later `sleep()` returns `false` immediately until the next `clear()`. The native AGT-9 loop would report a false STOP, and the JS AGT-9 loop would spin without waiting. The window is tiny (STOP pressed at the exact moment a task starts), but the fix is one annotation: make `request()` `@Synchronized`.
2. **[AGT-8] `cls` and `id` are escaped but not JSON-quoted.** An app can set any accessibility class name or view id at runtime, including newlines, so it can add extra lines that look like instructions *inside* the wrapper. It still can't close the wrapper. The comment in `formatScreenForModel` claims this is impossible. Strip control characters from `cls`/`id` (in Kotlin `shortClass`/`shortId` or in TS) before M4.
3. **[M3] Error mapping.** `providerErrorCategory` maps every `TypeError` to `AI_NETWORK`, including programming errors inside a provider. Narrow it when the real providers land (e.g. by message or by wrapping `fetch` only).
4. **[OSS] Windows-only breakage in npm scripts.** The scripts use POSIX `APP_VARIANT=development cmd`, which fails for Windows contributors. Consider `cross-env` before M9. Fail-closed still holds there: the Debug screen just won't appear.
5. **[Tests] Misleading harness test.** "STOP during the AI call cancels it on the pretend phone" (`tests/harness/harness.test.ts`) uses a ScriptedProvider that resolves at once, so the post-call STOP check would pass it too. Real cancellation is covered in `tests/unit/scripted.test.ts`. Rename the harness test, or make its provider wait for the signal.
6. **[Docs] `running` comment.** The comment on `AgentForegroundService.running` says it resets "on onDestroy", but only `stop()` resets it. Behaviour is still safe because of the `inForeground` check, so this is just a wording fix.

## Questions for the owner (product decisions only)
None.

## Commands run and results
| Command | Result |
|---|---|
| `npx tsc --noEmit` | pass |
| `npm run lint` (max-warnings 0) | pass |
| `npx jest` | 82/82 pass (9 suites) |
| `npx playwright test` (dev web export) | 3/3 pass |
| `./gradlew :seedha-agent:compileDebugKotlin :seedha-agent:testDebugUnitTest --rerun` | BUILD SUCCESSFUL; Kotlin 19/19 (11 ScreenCompactor, 5 GuardsAndDebug, 3 StopSignal) |
| `env -u APP_VARIANT -u EAS_BUILD_PROFILE npx expo config --json` | `extra.buildProfile=production`, `debugTools=false` |
| Full app `:app:assembleDebug`, sandbox build, `scripts/test-db.sh` | not re-run this round (no changes to sandbox or SQL; module compile verified); all passed in round 1 |
