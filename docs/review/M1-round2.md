# Review M1 round 2
Verdict: PASS

Branch `m1-accounts`, commits `30dd03b..a89feef` (after review commit `590a18a`). I checked every round-1 item in the code. SHOULD-5 (merging remote blocked/payment lists with a built-in minimum) is deferred to M5 with the coordinator's agreement.

Accepted blockers still apply and don't block PASS:
- No hosted Supabase, so hosted sign-in and deploy are untested.
- Edge Functions are tested at handler level plus `deno check` only.
- Legal drafts are pending owner review (QUESTIONS 2–4).

## Round-1 items
| Item | Status | Evidence |
|---|---|---|
| MUST-1 PKCE for Google sign-in | ✅ | `src/backend/supabase.ts`: `flowType: 'pkce'`, and `./cryptoPolyfill` is imported first. `src/backend/cryptoPolyfill.ts` fills `getRandomValues` and `subtle.digest('SHA-256')` from expo-crypto, so S256 is used, not `plain`. `src/backend/auth.ts` `parseAuthCallback` refuses any `access_token`/`refresh_token`/`provider_token`/`provider_refresh_token` in query or fragment and accepts only `code` (+ `sb_flow_id`) or `error`. `completeOAuthRedirect` → `exchangeCodeForSession(code, {flowId})`, and the signature matches the installed auth-js (`GoTrueClient.js:1259`). `googleSignIn.ts` no longer calls `setSession`. A grep of `src/` finds no `auth.setSession` call anywhere; only React state setters use that name. On web, auth-js with `flowType: 'pkce'` throws "Not a valid PKCE flow url" for implicit fragments (`GoTrueClient.js:3270`). Tests: `tests/unit/accountAuth.test.ts` (code accepted, tokens rejected, error, no code), `tests/unit/cryptoPolyfill.test.ts`, Playwright "uses PKCE (S256) and exchanges a one-time code" (checks `code_challenge_method=s256`, a 43-character challenge, and a verifier match at exchange) and "tokens placed in the URL do not sign anyone in". DECISIONS.md supersedes the implicit decision. `app.md` is updated. |
| SHOULD-1 auto-refresh on resume | ✅ | `src/backend/autoRefresh.ts` `bindAutoRefresh` (start when active, stop otherwise, stop on unmount), wired in `AuthProvider.tsx` on native only; unit test. |
| SHOULD-2 opt-out deletes command text | ✅ | `supabase/migrations/20261217000100_m1_privacy_fixes.sql`: an `after update of share_command_text` trigger nulls `tasks.command_text` for that user on true→false (security definer, `search_path=''`, revoked from public). SQL test "opt-out deleted stored command text". |
| SHOULD-3 native data in device wipe | ✅ | `PhoneAgentModule.kt` `clearLocalData` clears the recorder plus `NativeLoopTest.clear`, which cancels the job and clears the `agent_debug` prefs. `wipeLocalData` calls it. Unit test spies on the call. Mock and types are updated. |
| SHOULD-4 export account fields | ✅ | `export_my_data()` adds `account.email`, `sign_in_method` and `sign_in_methods` from `auth.jwt()`, i.e. the server-verified token, not client input. The function stays security invoker; grants are re-applied. 3 SQL checks. |
| SHOULD-6 extra cross-user tests | ✅ | `m1_core_rls.sql`: "A inserting a consent for B" denied, and "A could not update B profile" verified. 48 checks total. |

## Requirement matrix
| ID | Status | Evidence | Note |
|---|---|---|---|
| ONB-1 | ✅ | As above, plus round-1 evidence (email OTP, session persistence, Playwright sign-in/out/reload) | Hosted Google sign-in is untested (accepted blocker). |
| ONB-3 | ✅ | Unchanged from round 1 | |
| PRIV-1 | ✅ | Edge Function + cascade (round 1) + native wipe (round 2) | |
| PRIV-2 | ✅ | `export_my_data()` with account fields; RLS scoped | |
| PRIV-3 | ⚠️ owner note | In-app part done; QUESTIONS 2–4 open | Accepted per coordinator. |
| M1 backend (7 tables + RLS, functions, remote config client) | ✅ | Round-1 evidence; new migration keeps the RLS model | |
| Docs | ✅ | DECISIONS, `app.md`, `backend.md`, `native-module.md`, `tech-stack.md` (expo-crypto), `testing.md`, `folder-map.md`, TRACEABILITY, STATUS | They match the code. |

## MUST fix (blocks PASS)
None.

## SHOULD fix (doesn't block)
1. **[PRIV-1 edge] Deleting the account mid-test leaves the foreground service running.** `NativeLoopTest.clear()` cancels the coroutine, but `AgentForegroundService.stop()` and the result callback come after the loop, so cancellation skips them. If the account is deleted while a native AGT-9 test runs (dev/preview only), the foreground service and wake lock stay up until the 10-minute cap. Stop the service in a `finally` block inside the coroutine, or in `clear()`.
2. **[Phone checkpoint] Google sign-in isn't in the phone checklist.** Hermes crypto and the PKCE round trip are only proven on web and in unit tests. Add a Google sign-in step (and an email-code step on the main sign-in screen) to `docs/qa/PHONE-CHECKLIST.md` for the next APK, since `expo-crypto` is a new native dependency.
3. Carry-forward (accepted): M1 round-1 SHOULD-5, to be handled in M5.

## Questions for the owner (product decisions only)
None new. QUESTIONS 2–4 are still open.

## Commands run and results
| Command | Result |
|---|---|
| `npx tsc --noEmit` | pass |
| `npm run lint` (max-warnings 0) | pass |
| `npx jest` | 122/122 pass |
| `npx playwright test` | 16/16 pass |
| `bash scripts/test-db.sh` | 3 migrations applied; debug_reports 7/7; m1 core 48/48 pass |
| `deno check remote-config/index.ts delete-account/index.ts` | exit 0 |
| `./gradlew :seedha-agent:compileDebugKotlin :seedha-agent:testDebugUnitTest --rerun` | BUILD SUCCESSFUL; Kotlin 19/19 |
| Secret scan of the round-2 diff (key patterns) | clean |
| Full app `assembleDebug` | not re-run (developer reports pass; module compile verified) |
