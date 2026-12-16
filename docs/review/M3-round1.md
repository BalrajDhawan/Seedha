# Review M3 round 1
Verdict: CHANGES_REQUESTED

Scope: AI-1…AI-6 on `m3-ai` (`git diff 1111f4d...HEAD`, 9 commits), plus the CLAUDE.md rules (keys, untrusted screen text, brand name, no pricing, `[native]`/`[ota]` tags, docs and TRACEABILITY) and carried-forward item 3 (TypeError → AI_NETWORK).

## Requirement matrix
| ID | Status | Evidence (file:line / test) | Note |
|---|---|---|---|
| AI-1 Provider choice + key walkthrough | ✅ | `src/ai/catalog.ts` (4 providers, numbered steps, official https links), `src/app/ai.tsx`, `src/app/ai-help/[provider].tsx`; `aiSettings.test.ts`, `e2e/web/ai.spec.ts` | The PRD says "screenshots/links"; links plus numbered steps satisfy that. ChatGPT is hidden unless `siwc_enabled` is on (`ai.tsx:20`). |
| AI-2 Key safety | ✅ | `secrets.ts` (expo-secure-store, chunked, memory-only on web, every name wiped on account deletion); keys only in headers (`gemini.ts:41` `x-goog-api-key`, `openai.ts` Bearer, `anthropic.ts:41` `x-api-key`); `registry.ts` reads the key at call time; `ProviderError` redacts provider text (`errors.ts`); key box `secureTextEntry`, autofill off (`ai.tsx:122-133`); masked as `••••••••1234`; logs say "AI key saved for gemini" only; `aiKeySafety.test.ts` | The test is meaningful: provider error bodies echo the key and the test proves redaction. It checks logs, the debug report, backend requests, AsyncStorage, URLs and bodies, and that each key goes only to its own host. Limits: it covers only remote-config requests to the backend (no task/analytics inserts exist yet), and ChatGPT tokens are not part of the echo scenario (SHOULD-4). |
| AI-3 Test connection | ✅ | `connection.ts` (plain message for every error kind × provider), `errors.ts` `classifyHttpError` (Gemini 429 → rate limit; insufficient_quota / credit / billing / 402 → AI_QUOTA; 401 → auth; 404 → model), `http.ts` (90 s timeout, STOP aborts, one retry only for 5xx and dropped connections); unit + e2e | It covers the PRD list: invalid key, no credit, rate limit, network. |
| AI-4 Model picker + remote-config default | ✅ | `remoteConfigDefaults.ts` (`default_models`, `model_options`), `remoteConfig.ts` (`MODEL_ID` regex, server values merged over built-ins, lists capped at 20), `settings.ts` `modelFor`/`modelChoices`, custom model id with validation, seed migration | Defaults are QUESTIONS 7 (owner). See SHOULD-1 for live evidence on the Gemini default. |
| AI-5 Continue with ChatGPT | ⚠️ (accepted partial) | `siwc/pkce.ts`, `siwc/flow.ts`, `siwc/platform.ts`, `chatgpt.ts`; native `loopback/LoopbackHttp.kt`, `LoopbackServer.kt`; `siwc.test.ts` (18), `LoopbackHttpTest` (8), `LoopbackServerTest` (3, real sockets) | The PRD itself allows shipping behind `siwc_enabled` = off. The endpoints are clearly marked as assumptions in code (`flow.ts:20-22`, `remoteConfigDefaults.ts`), DECISIONS, QUESTIONS 6, HUMAN-TODO 15/16 and TRACEABILITY ("partial"). This is a documented partial, not invented scope. Remote overrides are limited to `auth.openai.com` / `api.openai.com` over https (`remoteConfig.ts` `sanitizeSiwc`). The AC (Plus account completes a task, refresh, sign-out) stays open until PHONE-CHECKLIST N. Security review below. |
| AI-6 Provider abstraction | ✅ | `types.ts` (`AIProvider`, opaque `raw` per turn), `convert.ts`, one file per provider, `registry.ts`; `ScriptedProvider` unchanged; `aiProviders.test.ts` (27) | Raw replay (Gemini thought signatures, OpenAI encrypted reasoning with `store:false`, Claude thinking blocks) is tested. |
| Carried-forward 3 (TypeError ≠ always network) | ✅ | `errors.ts` `isNetworkFailure`, `loop.ts` `providerErrorCategory`; test "a programming TypeError is not" | The pattern is a little broad (SHOULD-5). |
| AGT-8 untrusted screen text | ✅ (unchanged) | `agent/screen.ts:64-86`, system rule `loop.ts:49` | Providers only change the transport. The practice run uses the same `runAgent` prompt and wrapper. |

### Security review: "Continue with ChatGPT" and the loopback listener
- **PKCE**: S256 with an 86-char verifier from WebCrypto (expo-crypto on Hermes). Matches the RFC 7636 test vector (test). A fresh verifier is made on every attempt. OK.
- **state / nonce**: 32 random bytes each. State is compared in constant time natively (`LoopbackHttp.kt` `MessageDigest.isEqual`) and checked again in JS (`flow.ts`). The nonce is sent but the id token is not verified; that is acceptable because the id token is only used to display the email, never for auth.
- **Listener**: binds `127.0.0.1` only (`LoopbackServer.kt:37`). Before the request counts, it checks method GET, exact `Host: 127.0.0.1:<port>` (blocks DNS rebinding), exact path, and the state. Other details:
  - 8 KB header cap.
  - Timeout clamped to 1 s – 15 min (10 min used).
  - Single-shot: it stops after the first valid request, and a new sign-in cancels the previous listener.
  - It binds before the browser opens, so a busy port aborts the sign-in instead of sending the code to whoever holds the port (`flow.ts`, `siwc.test.ts` "a busy port fails before the browser opens").
  - The page is static and escaped, with CSP `default-src 'none'`, no scripts, `no-store` and `no-referrer`. The return link is limited to a simple custom-scheme pattern.
- **Tokens**: kept only in secure storage, chunked. Refresh is single-flight (rotating refresh tokens) and tested. A 401 leads to one forced refresh and one retry. An `auth` failure on refresh signs the user out. The scope must include `chatgpt.tokens.use.direct`, and tokens without a refresh token are refused. A client id from the callback is accepted only after the state check passes, and only as a safe character set. Sign-out removes local tokens; there is no remote revocation (documented, QUESTIONS 6b).
- **Remaining**: a local app can hold the single-threaded listener for 10 s per connection (SHOULD-3); `reuseAddress` is set after bind, so it has no effect (SHOULD-3).

### Practice with your AI
`src/ai/practice.ts`:
- `openApp` works only for the sandbox package; `tap`, `typeText` and `scroll` work only while the sandbox app is on screen.
- Taps on nodes whose text, description or id matches Send / Pay / Pay now / Buy / Place order / Checkout / Delete (and the Hindi भेजें/भेजो/भुगतान/खरीदें) are refused.
- I checked this against the practice app's real labels (Send, Pay now, Place order, Checkout, भुगतान करें). All are covered.
- Password fields stay protected by the native guard (M0).

There is one fail-open case: a tap on an index that is not in the latest snapshot goes through (SHOULD-2). This feature was not requested in the PRD. It is test tooling recorded in DECISIONS; see Questions.

### Migration `20261218000000_m3_ai_defaults.sql`
- The dropped constraint name `tasks_failure_category_check` matches Postgres's auto-name for the inline column check in `20261217000000_m1_core.sql:91`. The new list matches `ERROR_CATEGORIES` (12 values, including AI_QUOTA).
- The seed is idempotent: `default_models` is updated in place, and the new keys use `on conflict do nothing`.
- `npm run test:db` passes, but no SQL test covers AI_QUOTA (SHOULD-6).

## MUST fix (blocks PASS)
1. **[AI-1/AI-3/AI-6, tests] `npm test` fails in this project's own cloud environment.** Where: `tests/harness/liveGemini.test.ts:16-18` turns the live suite on whenever `GEMINI_API_KEY` is set. That variable is always set in these sessions (STATUS handoff), so the "opt-in" test is effectively always on. With the default model `gemini-3.5-flash`, it failed 2/3 twice in a row: test connection `ok:false`, and the practice task returned `AI_RATE_LIMIT`. Result: `Tests: 2 failed, 246 passed`, exit 1. With `GEMINI_LIVE_MODEL=gemini-3.5-flash-lite` it passed 3/3.

   Why it matters: the PASS gate and future reviews depend on a green, deterministic `npm test`. A provider-side 429/503 must not turn the suite red. This is the flakiness raised in QUESTIONS 7.

   Done looks like:
   - Live tests run only with an explicit opt-in, for example `LIVE_AI=1` together with the key, or a separate `npm run test:live` that the default Jest projects do not match.
   - Inside the live suite, a 429/503/timeout from the provider is reported as inconclusive (skipped with a clear note), not as a failure. A wrong-key or protocol error still fails.
   - `npm test` exits 0 here with the key present, and STATUS and `docs/architecture/testing.md` describe how to run the live tests.

## SHOULD fix (doesn't block)
1. **[AI-4] Gemini default model.** Today, with the session key, the default `gemini-3.5-flash` returned a rate limit even for the one-call connection test, while `gemini-3.5-flash-lite` passed every live run (this review and the developer's own runs in STATUS). A user's first "Test connection" failing on the default is a bad first experience. The default lives in remote config, so this is the owner's call (QUESTIONS 7); the evidence favours flash-lite.
2. **[AI-6, practice] Fail closed on unknown nodes.** `src/ai/practice.ts:32` lets a tap through when the index is not in the latest snapshot (`n` undefined). Refuse it instead (`ELEMENT_NOT_FOUND`), so the Send/Pay fence cannot be bypassed by a stale or invented index.
3. **[AI-5, loopback] Listener hardening.**
   - (a) The listener handles one connection at a time with a 10 s read timeout (`LoopbackServer.kt:70`). Any app on the phone can open idle connections to `127.0.0.1:1455` and delay the real redirect. Use a 2 s head-read timeout, or handle each connection on its own short-lived thread.
   - (b) `reuseAddress = true` is applied after bind (`LoopbackServer.kt:37`), where it has no effect. Remove it, or bind with an unbound `ServerSocket()` + `setReuseAddress` + `bind`.
4. **[AI-2] Extend `aiKeySafety.test.ts` to ChatGPT tokens.** Save a JWT-shaped access token, run a 401 → refresh path whose error echoes the token, and assert it is absent from logs and the debug report. That case currently relies only on the JWT/Bearer redaction patterns.
5. **[Carried-forward 3] Narrow the network pattern.** `ssl|tls|certificate` in `src/ai/errors.ts:50` matches any TypeError whose message merely contains those letters, for example a property named `tls`. Anchor it, for example `\b(ssl|tls)\b handshake|certificate`.
6. **[AI-3, DB] Add a SQL test** in `supabase/tests/` that inserts a task with `failure_category = 'AI_QUOTA'` (accepted) and an unknown value (rejected). It should also assert that exactly one check constraint exists on the column, so a future rename cannot leave the old constraint in place.
7. **[Docs]** `docs/diagrams/agent-loop.drawio` does not show the two loop changes: the provider `raw` turn data is replayed, and errors are mapped through `isNetworkFailure`. Add a label.

## Questions for the owner (product decisions only)
- **QUESTIONS 6 / AI-5**: OK to treat "Continue with ChatGPT" as done for M3 in its current form? That means built, tested with mocks, off by default, with the endpoints as unverified assumptions until HUMAN-TODO 15 (allow developers.openai.com) and 16 (a Plus account on the phone). The PRD's fallback clause allows this; please confirm.
- **QUESTIONS 7 / AI-4**: Gemini default, `gemini-3.5-flash` or `gemini-3.5-flash-lite`? See SHOULD-1.
- **"Practice with your AI" on the home screen**: this is not in the PRD. It is useful for phone checkpoints. Keep it visible in release builds, or show it in dev/preview builds only?

## Commands run and results
| Command | Result |
|---|---|
| `npx tsc --noEmit` | exit 0 |
| `npm run lint` | exit 0, 0 warnings |
| `npm test` (with `GEMINI_API_KEY` set, as in every session) | **exit 1**: 22 suites, 246 passed, 2 failed (`liveGemini.test.ts`: test connection `ok:false`; practice task `AI_RATE_LIMIT`). Re-run: same 2 failures. |
| `env -u GEMINI_API_KEY npx jest` | 21 suites passed, 245 passed, 3 skipped |
| `GEMINI_LIVE_MODEL=gemini-3.5-flash-lite npx jest tests/harness/liveGemini.test.ts` | 3/3 passed |
| `npm run test:web` | 49 passed (2.1 min) |
| `npm run test:db` | exit 0, "m1 core RLS: all checks passed" (migrations including M3 apply cleanly) |
| `npm run prebuild:android` then `cd android && ANDROID_HOME=/opt/android-sdk ./gradlew :seedha-agent:testDebugUnitTest --rerun` | exit 0, 38 tests: LoopbackHttpTest 8, LoopbackServerTest 3, PermissionLogicTest 8, ScreenCompactorTest 11, GuardsAndDebugTest 5, StopSignalTest 3; 0 failures |
| Grep of added lines for keys/JWTs (`sk-…`, `AIza…`, `eyJhbGci…`) and hard-coded app names | none (test keys are split strings; the only "Seedha" is the Notion page title in STATUS) |
| Commit tags | `[native]` on 2dc24b8 (loopback, expo-secure-store) and 443035a (secure-store plugin); the rest `[ota]`. Correct. |
