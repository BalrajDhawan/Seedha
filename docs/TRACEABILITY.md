# Traceability — requirement → code → tests

Every PRD requirement ID, the milestone that delivers it, the files that implement it, the tests that cover it, and its status.
The Developer keeps this current; the Reviewer and QA verify it against the code (never trust this table alone).

Status values: not started · in progress · done · partial · blocked · deferred

| ID | Milestone | Files | Tests | Status |
|---|---|---|---|---|
| ONB-1 | M1 | — | — | not started |
| ONB-2 | M2 | — | — | not started |
| ONB-3 | M1 | — | — | not started |
| ONB-4 | M2 | — | — | not started |
| AI-1 | M3 | — | — | not started |
| AI-2 | M3 | — | — | not started |
| AI-3 | M3 | — | — | not started |
| AI-4 | M3 | — | — | not started |
| AI-5 | M3 | — | — | not started |
| AI-6 | M3 | — | — | not started |
| CMD-1 | M6 | — | — | not started |
| CMD-2 | M6 | — | — | not started |
| CMD-3 | M6 | — | — | not started |
| CMD-4 | M6 | — | — | not started |
| CMD-5 | M6 | — | — | not started |
| AGT-1 | M4 (M0 groundwork) | `.../AgentAccessibilityService.kt`, `PhoneAgentModule.kt`, `src/native/agent.ts`, `plugin/withPhoneAgent.js` | `tests/harness/harness.test.ts`; `tests/unit/plugin.test.ts`; Gradle compile; phone checklist CP1 B–C | partial (read/tap/type/scroll/back/home/open app/wait done; open link/intent in M4) |
| AGT-2 | M4 (M0 groundwork) | `src/agent/loop.ts`, `src/agent/tools.ts`, `src/ai/types.ts` | `tests/harness/harness.test.ts`, `tests/unit/scripted.test.ts` (incl. typed provider errors) | partial (minimal loop; limits hard-coded, remote config in M1/M4) |
| AGT-3 | M4 (M0 groundwork) | `.../AgentForegroundService.kt`, `src/native/permissions.ts` | phone checklist CP1 D | partial (service built; 3-min proof pending phone) |
| AGT-4 | M4 (M0 groundwork) | `.../StopPill.kt`, `.../StopReceiver.kt`, `AgentRuntime.kt`, `StopSignal.kt`, STOP subscription + AbortSignal in `src/agent/loop.ts` | Kotlin `StopSignalTest` (3); `tests/unit/scripted.test.ts` (STOP aborts AI call, deaf provider, wakes wait, before acting); harness STOP tests (2); `tests/unit/agt9.test.ts` (mock sleep woken); phone CP1 step 9 | partial (pill + < 1 s halt in code; phone proof pending) |
| AGT-5 | M4 (M0 groundwork) | `.../screen/ScreenCompactor.kt`, `CompactScreen.kt`, `src/agent/screen.ts` | Kotlin `ScreenCompactorTest` (11); harness fixture format tests | partial (compaction + token estimate done; < 4k tokens to verify on real apps) |
| AGT-6 | M4 | — | — | not started |
| AGT-7 | M4 | — | — | not started |
| AGT-8 | M4 (M0 groundwork) | `src/agent/screen.ts` (`formatScreenForModel`, `escapeUntrusted`), default prompt in `src/agent/loop.ts` | `tests/unit/screen.test.ts` (wrapper-breakout attack), harness "untrusted" test | partial (wrapper cannot be forged; versioned prompt in M4) |
| AGT-9 | M0 | `src/debug/agt9.ts`, `src/debug/agt9Store.ts`, `src/app/debug.tsx`, `modules/seedha-agent/android/.../NativeLoopTest.kt`, `.../debug/LoopSurvivalTracker.kt`, `.../AgentForegroundService.kt` | `tests/unit/agt9.test.ts`; Kotlin `GuardsAndDebugTest` (tracker); phone checklist CP1 D | in progress — both modes built; decision pending phone result |
| SAFE-1 | M5 | — | — | not started |
| SAFE-2 | M5 | — | — | not started |
| SAFE-3 | M5 | — | — | not started |
| SAFE-4 | M5 (M0 groundwork) | `.../guard/ActionGuard.kt`, compactor drops password text | Kotlin `GuardsAndDebugTest`, `ScreenCompactorTest`; harness password test | partial (password field only) |
| SAFE-5 | M5 | — | — | not started |
| SAFE-6 | M5 | — | — | not started |
| FOCUS-1 | M4 | — | — | not started |
| FOCUS-2 | Phase 2 (if not trivial) | — | — | not started |
| USE-1 | M7 | — | — | not started |
| USE-2 | M7 | — | — | not started |
| ANL-1 | M7 | — | — | not started |
| ANL-2 | M7 | — | — | not started |
| ANL-3 | M7 | — | — | not started |
| UPD-1 | M8 | — | — | not started |
| UPD-2 | M8 | — | — | not started |
| UPD-3 | M8 | — | — | not started |
| PRIV-1 | M1 | — | — | not started |
| PRIV-2 | M1 | — | — | not started |
| PRIV-3 | M1 | — | — | not started |
| PRIV-4 | M2 | — | — | not started |
| OSS-1 | M9 | — | — | not started |
| OSS-2 | M9 | — | — | not started |
| OSS-3 | M9 | — | — | not started |
| OSS-4 | M9 | — | — | not started |
| OSS-5 | M9 | — | — | not started |
| OSS-6 | M9 | — | — | not started |
| OSS-7 | M9 | — | — | not started |

## M0 supporting items (not PRD IDs)
| Item | Files | Tests | Status |
|---|---|---|---|
| Cloud setup script | `scripts/cloud-setup.sh`, `scripts/gradle/maven-central-mirror.init.gradle` | ran in this VM (33 s SDK install) | done |
| Expo app skeleton | `app.config.ts`, `src/brand.ts`, `src/app/*` | `tests/unit/appConfig.test.ts`, `tests/unit/brand.test.ts`, `e2e/web/*` | done |
| Sandbox practice app | `sandbox-target-app/` | Gradle `assembleDebug` | done (EAS build untested — no token) |
| Phone simulator harness | `tests/harness/*` | `npm test` (31) | done |
| Debug screen + reports | `src/app/debug.tsx`, `src/debug/*`, `supabase/migrations/20261216000000_debug_reports.sql`; fail-closed gate in `app.config.ts`; recorder gate `AgentRuntime.recordingEnabled` | `tests/unit/report.test.ts`, `tests/unit/redact.test.ts`, `tests/unit/appConfig.test.ts` (no env / unknown profile → off), `supabase/tests/debug_reports_rls.sql`, `e2e/web/settings-debug.spec.ts` | done (live upload untested — no Supabase project) |
| EAS config | `eas.json`, `sandbox-target-app/eas.json` | `npx expo config` per profile | done (build not run — no token) |
