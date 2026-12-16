# Review M3 round 2
Verdict: PASS

Scope: commits a1953ef, d84d64d, d95623c, 98184d0 and 030ab46 on `m3-ai` (`git diff 158fb55..HEAD`, head 030ab46), checked against `docs/review/M3-round1.md` and the answers to QUESTIONS 6–8.

## Requirement matrix
| ID | Status | Evidence (file:line / test) | Note |
|---|---|---|---|
| AI-1 | ✅ | unchanged from round 1 | |
| AI-2 Key safety | ✅ | `src/ai/http.ts` `scrubSecrets` (strips every sent header value from error bodies before classification), `siwc/flow.ts` (scrubs code, verifier and refresh token from token-endpoint errors); `aiKeySafety.test.ts` new ChatGPT case (401 → refresh → 401, with the API and the token endpoint both echoing tokens; checks logs, debug report, URLs, hosts and AsyncStorage) | The scrub no longer depends on regex shapes, so it also covers opaque refresh tokens (`rt_…`). |
| AI-3 | ✅ | `errors.ts:50` narrower network pattern, with tests for bug-type TypeErrors (`'tls'` property, `sslOptions`, `config.timeout`) → not network | Carried-forward 3 closed. |
| AI-4 | ✅ | Gemini default `gemini-3.5-flash-lite` in `remoteConfigDefaults.ts`, the migration seed, docs and e2e; `supabase/tests/m3_ai_defaults.sql` | The migration was edited in place. That is fine here because STATUS (lines 60 and 78) confirms it has not been applied to the hosted project yet. Once it has been, changes must go in a new migration. |
| AI-5 | ⚠️ (accepted partial, unchanged) | `siwc_enabled` stays off (QUESTIONS 6); loopback hardened (below) | The PRD fallback clause covers this. The AC stays open until PHONE-CHECKLIST N with a Plus account. |
| AI-6 | ✅ | unchanged; practice guard fails closed (`practice.ts`, `ELEMENT_NOT_FOUND` test) | |

## Round 1 items
| Item | Status | Evidence |
|---|---|---|
| MUST-1 live tests in `npm test` | Fixed | Moved to `tests/live/gemini.live.test.ts`, which the default Jest projects do not match. Runs only with `LIVE_AI=1` + key via `npm run test:live` (`jest.live.config.js`). Rate limit / server / network results are logged as INCONCLUSIVE; a wrong key not reported as `auth`, a refused request or an unreadable answer still fail; "never tap Send" is always asserted. `npm test` exits 0 here with `GEMINI_API_KEY` set. |
| SHOULD-1 Gemini default | Done (QUESTIONS 7) | flash-lite in the defaults, the seed and the picker order; e2e updated |
| SHOULD-2 practice fail-closed | Fixed | `src/ai/practice.ts`: unknown index → `ELEMENT_NOT_FOUND`; unit test with indexes 999 and -1 checks that nothing is touched |
| SHOULD-3 loopback | Fixed | `LoopbackServer.kt`: one daemon thread per connection, 2 s read timeout, at most 16 at once (extra connections closed), CAS on the result (a second valid hit gets 409), the handler closes the server socket to wake `accept`, `reuseAddress` set before `bind`, backlog 16. New real-socket tests: three idle connections do not delay the real callback past the 2 s timeout; immediate re-bind works. |
| SHOULD-4 ChatGPT tokens in aiKeySafety | Fixed | New test; it also proves the refresh happened (the second token was used) |
| SHOULD-5 TLS pattern | Fixed | Word-bounded and paired with failure words, plus Node cert/SSL error codes; 8 new cases |
| SHOULD-6 SQL test | Fixed | `supabase/tests/m3_ai_defaults.sql`: exactly one check constraint, all 12 categories accepted, unknown refused, AI remote-config keys seeded, `siwc_enabled` false. Passes. |
| SHOULD-7 agent-loop diagram | Fixed | `agent-loop.drawio` has an "M3 provider layer" note (turn data replay, busy → retry once, AI_NETWORK / AI_QUOTA); PNG re-exported |

## Owner decisions (QUESTIONS 6–8)
- **Q6**: ChatGPT stays off. `siwc_enabled` is false in the defaults and the SQL test asserts it.
- **Q7**: flash-lite. Changed in code, the seed, docs and tests.
- **Q8**: "Practice with your AI" appears only when `buildInfo.debugTools` is true (`practice.ts` `isAiPracticeVisible`, `index.tsx`), the same switch as the Debug screen (`debug.tsx:29`, `settings.tsx:28`). It has a unit test and an e2e test for the dev build.

All three answers are recorded as given "by the session watcher on the owner's behalf". All three match the conservative option and the round-1 recommendations, so I do not block on them. The owner should still confirm them in person (see Questions).

## The file move in the `[native]` commit a1953ef
a1953ef renames `tests/harness/liveGemini.test.ts` → `tests/live/gemini.live.test.ts` with 0 content changes. The `[native]`/`[ota]` tag tells the owner whether a new APK is needed. A test file is never shipped, so this rename cannot cause an OTA/APK mismatch.

Every commit stays green:
- At a1953ef the moved file matches no Jest project, so it is simply not run.
- 030ab46 then adds the live config.

No action needed. Mixing them is only a little untidy for history readers.

## MUST fix (blocks PASS)
None.

## SHOULD fix (doesn't block)
1. **[AI-2] `scrubSecrets` scrubs every header value of 12+ characters**, including `application/json` and `text/event-stream` (`src/ai/http.ts`, call site in `aiRequestOnce`). It is harmless today, but provider error text that quotes a content type comes out garbled. Pass only the credential headers (`authorization`, `x-api-key`, `x-goog-api-key`).
2. **[Tests] `test:live` uses POSIX `LIVE_AI=1 jest …`** (`package.json`). This fails on Windows. It is the same item as carried-forward 4 (`cross-env`, before M9).
3. **[AI-5] Loopback threads.** Up to 16 daemon threads per sign-in, each living ≤ 2 s, is fine. Add a one-line note in `native-module.md` that the limit exists, so later changes keep it.

## Questions for the owner (product decisions only)
- QUESTIONS 6, 7 and 8 were answered by the session watcher on your behalf. Please confirm them yourself:
  - ChatGPT sign-in stays off until it is checked.
  - The Gemini default is `gemini-3.5-flash-lite`.
  - "Practice with your AI" appears in test builds only.

## Commands run and results
| Command | Result |
|---|---|
| `npx tsc --noEmit` | exit 0 |
| `npm run lint` | exit 0, 0 warnings |
| `npm test` (with `GEMINI_API_KEY` set) | **exit 0**: 21 suites, 257 passed |
| `npm run test:web` | 50 passed (2.1 min) |
| `npm run test:db` | exit 0: "m1 core RLS: all checks passed", "m3 ai defaults: all checks passed" |
| `cd android && ANDROID_HOME=/opt/android-sdk ./gradlew :seedha-agent:testDebugUnitTest --rerun --offline` | exit 0, 40 tests: LoopbackHttpTest 8, LoopbackServerTest 5, PermissionLogicTest 8, ScreenCompactorTest 11, GuardsAndDebugTest 5, StopSignalTest 3; 0 failures |
| `npm run test:live` (once, default `gemini-3.5-flash-lite`) | 3/3 passed, none inconclusive |
