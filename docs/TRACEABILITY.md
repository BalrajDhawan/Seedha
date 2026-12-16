# Traceability — requirement → code → tests

Every PRD requirement ID, the milestone that delivers it, the files that implement it, the tests that cover it, and its status.
The Developer keeps this current; the Reviewer and QA verify it against the code (never trust this table alone).

Status values: not started · in progress · done · partial · blocked · deferred

| ID | Milestone | Files | Tests | Status |
|---|---|---|---|---|
| ONB-1 | M1 | `src/app/sign-in.tsx`, `src/app/auth-callback.tsx`, `src/backend/redirect.ts`, `src/backend/auth.ts` (PKCE callback), `src/backend/googleSignIn.ts`, `src/backend/cryptoPolyfill.ts`, `src/backend/autoRefresh.ts`, `src/backend/AuthProvider.tsx`, `src/backend/supabase.ts` (session in AsyncStorage), `src/backend/gate.ts`, `src/app/_layout.tsx`; profile trigger in `supabase/migrations/20261217000000_m1_core.sql` | `tests/unit/accountAuth.test.ts` (PKCE code exchange, token redirects refused, auto-refresh), `tests/unit/cryptoPolyfill.test.ts`; `e2e/web/account.spec.ts` (email code, wrong code, Google PKCE round trip with S256 check, emailed link → /auth-callback, URL tokens ignored, reload keeps session, sign out); `supabase/tests/m1_core_rls.sql` (profile trigger) | done in cloud (live Google/email untested — needs Supabase project + Google client, HUMAN-TODO 9–10) |
| ONB-2 | M2 | — | — | not started |
| ONB-3 | M1 | `src/app/consent.tsx`, `src/backend/consent.ts`, `src/backend/AuthProvider.tsx`, `src/backend/gate.ts`; `consents` table (append-only) | `tests/unit/accountAuth.test.ts` (needsConsent, gate); `e2e/web/account.spec.ts` (cannot skip, version + timestamp recorded, re-ask on new version, save error); `m1_core_rls.sql` (append-only, own rows) | done |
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
| PRIV-1 | M1 | `src/app/delete-account.tsx`, `src/backend/account.ts` (`deleteMyAccount`, `wipeLocalData`), native `clearLocalData`, `supabase/functions/delete-account/*`; cascade FKs in migration | `tests/unit/edgeFunctions.test.ts`, `tests/unit/account.test.ts`, `e2e/web/account.spec.ts` (DELETE typed, function called, local storage empty), `m1_core_rls.sql` (cascade removes all rows) | done in cloud (function not deployed — HUMAN-TODO 11) |
| PRIV-2 | M1 | `export_my_data()` (incl. email + sign-in method, `20261217000100_m1_privacy_fixes.sql`), `src/backend/account.ts`, `src/backend/shareExport.ts`, `src/app/settings.tsx` | `m1_core_rls.sql` (own rows only, anon denied), `tests/unit/account.test.ts`, `e2e/web/account.spec.ts` (JSON download) | done |
| PRIV-3 | M1 | `docs/legal/privacy-policy.md`, `docs/legal/terms.md`, `scripts/build-legal.js`, `src/legal/*`, `src/app/legal/[doc].tsx`; links on sign-in, consent, settings | `tests/unit/legal.test.ts` (bundle in sync, DPDP/GDPR/US present, no hard-coded name, parser), `e2e/web/account.spec.ts` (reachable before/after sign-in) | partial — owner edits applied (Mumbai storage, Google data, governing law, contact); stays DRAFT until lawyer review before public release; website copy at M9/launch (QUESTIONS 3) |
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

## M1 supporting items (not PRD IDs)
| Item | Files | Tests | Status |
|---|---|---|---|
| Tables profiles, devices, consents, tasks, ai_calls, remote_config, app_versions with RLS | `supabase/migrations/20261217000000_m1_core.sql` | `supabase/tests/m1_core_rls.sql` (50 checks incl. "RLS on every public table") | done (local Postgres; not deployed) |
| Command text only with opt-in (ANL-1 groundwork) | triggers `private.strip_command_text`, `private.forget_command_text_on_opt_out` | `m1_core_rls.sql` (stored only after opt-in; deleted on opt-out) | done |
| Edge Function `remote-config` | `supabase/functions/remote-config/*` | `tests/unit/edgeFunctions.test.ts`, `npm run check:functions` | done (not deployed) |
| Edge Function `delete-account` | `supabase/functions/delete-account/*` | same | done (not deployed) |
| Remote config client (launch + 15 min + cache) | `src/config/remoteConfig*.ts`, `RemoteConfigProvider.tsx` | `tests/unit/remoteConfig.test.ts` (validation, clamping, cache, 304, errors, 15-min timer), `e2e/web/account.spec.ts` (version shown) | done |
| Device registration | `src/backend/device.ts` | `e2e/web/account.spec.ts` (upsert sent) | done |
| Data-model diagram | `docs/diagrams/data-model.drawio` + `.png` | — | done |
