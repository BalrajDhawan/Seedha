# Traceability — requirement → code → tests

Every PRD requirement ID, the milestone that delivers it, the files that implement it, the tests that cover it, and its status.
The Developer keeps this current; the Reviewer and QA verify it against the code (never trust this table alone).

Status values: not started · in progress · done · partial · blocked · deferred

| ID | Milestone | Files | Tests | Status |
|---|---|---|---|---|
| ONB-1 | M1 | `src/app/sign-in.tsx`, `src/app/auth-callback.tsx`, `src/backend/redirect.ts`, `src/backend/auth.ts` (PKCE callback), `src/backend/googleSignIn.ts`, `src/backend/cryptoPolyfill.ts`, `src/backend/autoRefresh.ts`, `src/backend/AuthProvider.tsx`, `src/backend/supabase.ts` (session in AsyncStorage), `src/backend/gate.ts`, `src/app/_layout.tsx`; profile trigger in `supabase/migrations/20261217000000_m1_core.sql` | `tests/unit/accountAuth.test.ts` (PKCE code exchange, token redirects refused, auto-refresh), `tests/unit/cryptoPolyfill.test.ts`; `e2e/web/account.spec.ts` (email code, wrong code, Google PKCE round trip with S256 check, emailed link → /auth-callback, URL tokens ignored, reload keeps session, sign out); `supabase/tests/m1_core_rls.sql` (profile trigger) | done in cloud (live Google/email untested — needs Supabase project + Google client, HUMAN-TODO 9–10) |
| ONB-2 | M2 | Native: `modules/seedha-agent/android/.../permissions/PermissionProbe.kt`, `PermissionLogic.kt`, `PhoneAgentModule.kt` (`getPermissionStates`, `openAppDetails`, `openNotificationSettings`, `requestBatteryExemption`, `openComponent`), plugin permissions `RECORD_AUDIO`, `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`. JS: `src/permissions/{checklist,copy,oem,actions,usePermissionStates}.ts`, `src/app/permissions.tsx`, `src/onboarding/SetupProvider.tsx`, `src/backend/gate.ts` (setup step), `src/app/_layout.tsx`, `src/app/settings.tsx` (Phone setup link), `src/app/index.tsx` (banner); task block in `src/agent/loop.ts` (`isReady` preflight), `src/agent/device.ts`, `src/native/agent.ts` | Kotlin `PermissionLogicTest` (8: incl. Android 15/16 `MODE_DEFAULT` never ✓, install-source classification); `tests/unit/permissions.test.ts` (checklist states, required step, loop refuses without Accessibility, wrappers pass `isReady` through, OEM family for 12 maker/brand pairs, tips, maker screen fallback, buttons → screens, mock); `tests/unit/onboarding.test.ts` (gate during setup); `tests/unit/plugin.test.ts` (new permissions); harness "no task starts while Accessibility is off"; `e2e/web/permissions.spec.ts` (15 ONB-2 tests: ✗ on fresh phone, Battery ✓ still points to maker steps, real ✓/✗, Android 12, buttons + re-check on resume, Check again, 5 OEM tips + fallback, tasks blocked, reachable from Settings and home banner); phone checklist M2 section (step 17 "never ✓ on a fresh install") | done in cloud — real-phone detection (esp. restricted settings on Android 15, OEM screens) unverified until the next phone checkpoint (needs a new APK) |
| ONB-3 | M1 | `src/app/consent.tsx`, `src/backend/consent.ts`, `src/backend/AuthProvider.tsx`, `src/backend/gate.ts`; `consents` table (append-only) | `tests/unit/accountAuth.test.ts` (needsConsent, gate); `e2e/web/account.spec.ts` (cannot skip, version + timestamp recorded, re-ask on new version, save error); `m1_core_rls.sql` (append-only, own rows) | done |
| ONB-4 | M2 | `src/onboarding/samples.ts` (U1, U6, U4), `src/app/tutorial.tsx`, `src/app/index.tsx` (command box filled from the chosen sample), links in `src/app/settings.tsx` and home | `tests/unit/onboarding.test.ts` (exactly U1/U6/U4, no send/call/delete/pay words incl. Hindi); `e2e/web/permissions.spec.ts` (3 samples, "Try this" fills the box, setup remembered after restart, reachable from Settings and home) | done (samples can be run once the AI is connected in M3/M4) |
| AI-1 | M3 | `src/ai/catalog.ts` (providers, steps, official links, key hints), `src/app/ai.tsx`, `src/app/ai-help/[provider].tsx`, `src/ai/AiConnectionProvider.tsx`, links in `src/app/settings.tsx` and home (`src/app/index.tsx`); gate allows `ai`/`ai-help` during setup (`src/backend/gate.ts`) | `tests/unit/aiSettings.test.ts` (4 providers, ≥3 steps, official https links only, no hard-coded name, key hints); `e2e/web/ai.spec.ts` (list, ChatGPT hidden when flag off, how-to pages + links, hint for a wrong-looking key); phone checklist K 31–32 | done in cloud (phone pending) |
| AI-2 | M3 | `src/ai/secrets.ts` (expo-secure-store, chunked, memory-only on web, `maskSecret`, wiper registered with `wipeLocalData`), `src/ai/registry.ts` (key read at call time → header), providers put keys only in headers (`gemini.ts` `x-goog-api-key`, `openai.ts` Bearer, `anthropic.ts` `x-api-key`), `src/ai/errors.ts` (provider messages redacted), `src/debug/redact.ts`; key box `secureTextEntry` in `src/app/ai.tsx`; new dependency `expo-secure-store` | `tests/unit/aiKeySafety.test.ts` (7: no key in log lines / debug report / backend requests / AsyncStorage / URLs / other providers; mask; account deletion wipes every secret); `tests/unit/aiProviders.test.ts` (key not in URL); `tests/unit/aiSettings.test.ts` (chunking, echoed key redacted); `e2e/web/ai.spec.ts` (password field, masked display, key not on page / in browser storage / in any backend request); phone checklist K 33–34, M 40 | done in cloud (needs new APK) |
| AI-3 | M3 | `src/ai/connection.ts` (`testConnection`, `failureMessage`), `src/ai/errors.ts` (`classifyHttpError`, `isNetworkFailure`), `src/ai/http.ts` (timeout), Test connection button in `src/app/ai.tsx` | `tests/unit/aiSettings.test.ts` (message for every kind × provider, no jargon; success with time; classification incl. Gemini 429 vs OpenAI quota; timeout); `tests/unit/aiProviders.test.ts` (HTTP → kind per provider: invalid key, no credit, rate limit, model, server); `e2e/web/ai.spec.ts` (success + invalid key, no credit, rate limit, offline); live: `tests/harness/liveGemini.test.ts` (real success + real wrong key); phone checklist L 35–38 | done |
| AI-4 | M3 | `src/config/remoteConfigDefaults.ts` (`default_models`, `model_options`), `src/config/remoteConfig.ts` (validation), `supabase/migrations/20261218000000_m3_ai_defaults.sql` (seed), `src/ai/settings.ts` (`modelFor`, `modelChoices`), model picker + custom model in `src/app/ai.tsx` | `tests/unit/aiSettings.test.ts` (defaults for every provider, server override, bad ids ignored, user pick wins, migration seed = built-in defaults); `e2e/web/ai.spec.ts` (recommended default pre-selected, pick another, custom model used in the request); `npm run test:db` (migration applies) | done (OpenAI default id unverified — QUESTIONS 7) |
| AI-5 | M3 | `src/ai/siwc/pkce.ts`, `src/ai/siwc/flow.ts` (`ChatGptSession`: dynamic client registration, authorize URL, callback checks, token exchange + scope check, single-flight refresh, sign-out), `src/ai/siwc/platform.ts` (Custom Tab, native listener, foreground notification), `src/ai/chatgpt.ts` (Responses API `stream:true`, `store:false`, 401 → refresh + retry); native `modules/seedha-agent/.../loopback/LoopbackServer.kt`, `LoopbackHttp.kt`, `PhoneAgentModule.kt` (`awaitLoopbackCallback`, `cancelLoopbackCallback`); remote config `siwc` (OpenAI hosts only) + flag `siwc_enabled` (off); diagram `docs/diagrams/chatgpt-sign-in.drawio` | `tests/unit/siwc.test.ts` (17: RFC 7636 vector, authorize params, first registration + issued id reuse, stable host id, cancel, busy port, timeout, forged state, reserved id refused, scope / refresh-token checks, refresh rotation single flight, rejected refresh signs out, sign-out removes chunked tokens, streamed provider, 401 retry, plan limit); Kotlin `LoopbackHttpTest` (8), `LoopbackServerTest` (3, real sockets); `tests/unit/aiSettings.test.ts` (endpoint lock); `e2e/web/ai.spec.ts` (flag on: sign-in, PKCE exchange, streamed test, sign-out; cancel); phone checklist N 41–47 | partial — built behind `siwc_enabled` (off); endpoints are assumptions (QUESTIONS 6); AC needs a ChatGPT Plus account on a real phone (HUMAN-TODO 15–16) |
| AI-6 | M3 | `src/ai/types.ts` (`AIProvider`, `raw` turn data), `src/ai/convert.ts`, `src/ai/gemini.ts`, `src/ai/openai.ts`, `src/ai/anthropic.ts`, `src/ai/chatgpt.ts`, `src/ai/scripted.ts`, `src/ai/registry.ts`, `src/ai/http.ts`, `src/ai/sse.ts`; loop keeps `raw` + narrowed error mapping (`src/agent/loop.ts`); `src/ai/practice.ts` (fenced practice run) | `tests/unit/aiProviders.test.ts` (27: id pairing, request/response mapping per provider, replay of Gemini signatures / Claude thinking / OpenAI reasoning, SSE, STOP abort, network vs bug); `tests/unit/aiSettings.test.ts` (practice fence: other apps + Send blocked); live `tests/harness/liveGemini.test.ts` (practice task on the pretend phone with real Gemini, never taps Send); phone checklist M 39, N 43 | done in cloud (OpenAI/Claude mocks only) |
| CMD-1 | M6 | — | — | not started |
| CMD-2 | M6 | — | — | not started |
| CMD-3 | M6 | — | — | not started |
| CMD-4 | M6 | — | — | not started |
| CMD-5 | M6 | — | — | not started |
| AGT-1 | M4 (M0 groundwork) | `.../AgentAccessibilityService.kt`, `PhoneAgentModule.kt`, `src/native/agent.ts`, `plugin/withPhoneAgent.js` | `tests/harness/harness.test.ts`; `tests/unit/plugin.test.ts`; Gradle compile; phone checklist CP1 B–C | partial (read/tap/type/scroll/back/home/open app/wait done; open link/intent in M4) |
| AGT-2 | M4 (M0 groundwork) | `src/agent/loop.ts`, `src/agent/tools.ts`, `src/ai/types.ts` | `tests/harness/harness.test.ts`, `tests/unit/scripted.test.ts` (incl. typed provider errors), `tests/unit/aiSettings.test.ts` (only real network failures are `AI_NETWORK`, M3) | partial (minimal loop; limits hard-coded, remote config in M1/M4) |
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
| PRIV-4 | M2 | `src/ui/theme.ts` (`makeTheme`, `contrastRatio`), `src/ui/AppearanceProvider.tsx` (`useTheme`, saved prefs), `src/ui/Button.tsx`, `src/ui/PrefSwitch.tsx`, `src/app/display.tsx`, voice-first switch on `src/app/tutorial.tsx` (first-run, off by default — QUESTIONS 5), all screens migrated to `useTheme()`, voice-first layout in `src/app/index.tsx` | `tests/unit/onboarding.test.ts` (large text scales all fonts + taller buttons, high contrast ≥ 7:1 for every pair, normal ≥ 4.5:1 for text, buttons, links, ok/bad on page and card, prefs parsing); `e2e/web/permissions.spec.ts` (toggles, black text, bigger font on home, voice-first layout, saved across reload, voice-first offered during setup and off by default, skipping keeps text-first) | done (voice button shows "coming soon" until CMD-2 in M6; voice-first stays off by default — QUESTIONS 5 answered) |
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

## M3 supporting items (not PRD IDs)
| Item | Files | Tests | Status |
|---|---|---|---|
| New error category `AI_QUOTA` | `src/agent/errors.ts`, `src/ai/errors.ts`, migration `20261218000000_m3_ai_defaults.sql` (check constraint) | `tests/unit/aiProviders.test.ts`, `npm run test:db` | done |
| Carried-forward 3: not every TypeError is a network error | `src/ai/errors.ts` (`isNetworkFailure`), `src/agent/loop.ts` (`providerErrorCategory`), `src/ai/http.ts` | `tests/unit/aiSettings.test.ts` (9 cases), `tests/unit/aiProviders.test.ts` | done |
| Practice with your AI (fenced) | `src/ai/practice.ts`, `src/app/index.tsx` | `tests/unit/aiSettings.test.ts` | done in cloud |
| ChatGPT sign-in diagram | `docs/diagrams/chatgpt-sign-in.drawio` + `.png` | — | done |
