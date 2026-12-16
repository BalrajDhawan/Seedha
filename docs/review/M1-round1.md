# Review M1 round 1
Verdict: CHANGES_REQUESTED

Branch `m1-accounts`, commits `4708012..99cbde2` on top of `70a5f45` (M0 PASS). In scope: ONB-1, ONB-3, PRIV-1, PRIV-2, PRIV-3 and the M1 backend (7 tables with RLS, Edge Functions `remote-config` and `delete-account`, remote config client).

Accepted blockers (don't block PASS):
- No hosted Supabase, so hosted sign-in and deploy are untested.
- Edge Functions are tested at handler level plus `deno check` only.
- Legal texts are drafts (QUESTIONS 2–4).

The backend is strong: RLS on every table, cross-user denial tested, cascade delete tested, command-text opt-in enforced in the database. One MUST: the Google sign-in flow.

## Requirement matrix
| ID | Status | Evidence (file:line / test) | Note |
|---|---|---|---|
| ONB-1 | ⚠️ Partial | `src/backend/auth.ts` (email OTP), `src/backend/googleSignIn.ts`, `src/backend/supabase.ts` (AsyncStorage + `persistSession`), `src/backend/AuthProvider.tsx`, `src/backend/gate.ts`, `src/app/sign-in.tsx`; `tests/unit/accountAuth.test.ts`; Playwright "email code flow signs in", "session survives a reload", "sign out returns to sign-in" | Email path and session persistence are OK. The Google path uses the implicit flow over a custom scheme. See MUST-1. |
| ONB-3 | ✅ | `src/app/consent.tsx` (what it sees, where it goes, what is stored, explicit button), `src/backend/consent.ts` (`CONSENT_VERSION`), `gate.ts` (only consent/legal/settings/debug/delete reachable until given); `consents` table is append-only with `version` + `created_at`; SQL "consents are append-only"; Playwright "cannot be skipped… records kind + version + timestamp", "older consent version asks again", "error stays on consent" | Enforced in the client gate. That's acceptable: the agent runs on the device and the backend serves no agent data. |
| PRIV-1 | ✅ | `supabase/functions/delete-account/{handler,index}.ts` (validates the caller's token with `admin.auth.getUser(token)`, deletes only that id, needs `{"confirm":"DELETE"}`, `verify_jwt: true`); all tables `on delete cascade` (including M0 `debug_reports`); `src/backend/account.ts` `wipeLocalData` (AsyncStorage.clear, wipers, log, native screen buffer); SQL cascade checks (5); `tests/unit/edgeFunctions.test.ts`; Playwright delete test | The service role is used only server-side and only on the caller's own id. Small device-side gap: SHOULD-3. |
| PRIV-2 | ⚠️ Partial (non-blocking) | `export_my_data()` (security invoker, so RLS scopes it to the caller); `src/backend/account.ts`, `shareExport.ts`; SQL "export has A tasks / B export is empty / anon export denied"; Playwright export test | It only returns own data. It leaves out the email and sign-in method, which the privacy policy says are stored (SHOULD-4). |
| PRIV-3 | ⚠️ owner note | `docs/legal/*.md` bundled by `scripts/build-legal.js` into `src/legal/texts.generated.ts` (a unit test fails if stale); `src/app/legal/[doc].tsx`; links from consent, settings and sign-in; Playwright "reachable before and after sign-in" | The in-app part is done. Texts are drafts and there is no website yet: QUESTIONS 2–4 are open for the owner. |
| M1 backend: 7 tables + RLS | ✅ | `supabase/migrations/20261217000000_m1_core.sql`; `supabase/tests/m1_core_rls.sql` (42 checks, including "RLS enabled on every public table", cross-user read/update/delete/insert denial, ai_call→foreign task denied, anon denied) | `force row level security` and explicit grants (revoke-all first). Profile created by a trigger. |
| Command text only with opt-in | ✅ | `private.strip_command_text` trigger (insert + update), default `share_command_text=false`; SQL "dropped without opt-in" / "kept after opt-in" | Opting out doesn't purge existing rows (SHOULD-2). |
| No keys / screen text stored | ✅ | Schema has no such columns. `devices` uses a random install id, not a hardware id. | |
| remote-config function + client | ✅ | `supabase/functions/remote-config/*` (public, ETag/304, anon key, RLS public-read); `src/config/remoteConfig.ts` (validation per key, clamped limits, cache, refresh in flight deduplicated), `RemoteConfigProvider.tsx` (launch + every 15 min + on resume when stale); `tests/unit/remoteConfig.test.ts`; Playwright version shown | The public payload holds only limits, flags, kill switches, empty lists and version numbers. Nothing sensitive. |
| M0 carry-over (StopSignal race) | ✅ | `StopSignal.kt` `request()` now `@Synchronized` | |
| Scope / no pricing | ✅ | `price_table` is AI-token cost estimate data (USE-2), labelled as such. No payment or paywall code. | |
| Docs | ✅ | `docs/architecture/{app,backend,overview,folder-map,tech-stack,testing}.md`, `data-model.drawio`/png, `architecture.drawio`/png, DECISIONS, HUMAN-TODO (redirect URL, Google client), TRACEABILITY | Docs match the code. After MUST-1, update `app.md` and DECISIONS. |

## MUST fix (blocks PASS)
1. **[ONB-1 / security] Google sign-in must use PKCE, not the implicit flow.**
   - **Where:** `src/backend/googleSignIn.ts`, `src/backend/supabase.ts` (no `flowType`, so supabase-js defaults to `implicit`), `src/backend/auth.ts` `parseAuthRedirect`.
   - **Why it matters:** with the implicit flow Supabase puts the **access token and the long-lived refresh token** in the redirect `phoneagent://auth-callback#access_token=…&refresh_token=…`. On Android any installed app can declare the same custom scheme (and `phoneagent` is a generic word), so a malicious app can receive that intent and take over the account: read usage and opted-in command text, delete the account. RFC 8252 §8.1 requires PKCE for native apps for exactly this reason, and OAuth 2.1 removes the implicit grant. The DECISIONS.md reason ("needs a crypto polyfill on Hermes") is a small cost: PKCE is feasible here.
     - Set `flowType: 'pkce'` in `createClient`.
     - Add a `crypto.getRandomValues` polyfill (`expo-crypto`'s `getRandomValues`, or `react-native-get-random-values`, imported before supabase-js). This is a native dependency, but M1 already carries a `[native]` change (expo-web-browser), so no extra APK.
     - After `openAuthSessionAsync` returns, read `code` from the query and call `sb.auth.exchangeCodeForSession(code)`. The code verifier is stored in the same AsyncStorage by auth-js.
     - If `crypto.subtle` is missing, auth-js falls back to the `plain` method. That still stops redirect interception, because the verifier only ever travels inside the Custom Tab's request to Supabase, never through the deep link. Prefer S256 if a digest polyfill is cheap.
     - Email OTP (`verifyOtp`) and web (`detectSessionInUrl`) keep working with PKCE.
   - **Done looks like:**
     - PKCE flow in the client.
     - The redirect handler accepts only `code` (or `error`) and refuses tokens in the fragment.
     - Unit tests: the code is extracted and exchanged; a redirect carrying `access_token` is not accepted.
     - The Playwright Google test is updated.
     - A DECISIONS.md entry supersedes the implicit-flow decision.
     - `docs/architecture/app.md` is updated.

## SHOULD fix (doesn't block)
1. **[ONB-1] Token refresh on app resume.** No AppState-driven token refresh. Supabase's React Native guidance is `AppState` → `sb.auth.startAutoRefresh()` / `stopAutoRefresh()`, because JS timers pause in the background. Without it, the first request after a long background period can carry an expired token.
2. **[Privacy] Command text survives opt-out.** Turning `share_command_text` off doesn't delete stored command text, yet the privacy policy says command text is kept "until you switch it off". Add a trigger on `profiles` that nulls `tasks.command_text` for the user when the flag goes false, with a SQL test. Needed before M7 adds the "Help improve" toggle.
3. **[PRIV-1] Native data survives account deletion.** The device wipe misses the native `SharedPreferences` file `agent_debug` (AGT-9 result, including the package names of apps the user opened). It's dev/preview only today, but PRIV-1 says "everything on this phone". Add a native `clearLocalData()`, or register it as a wiper.
4. **[PRIV-2] Export is missing email and sign-in method.** `export_my_data()` doesn't include them, though the privacy policy lists both as stored. Add `auth.jwt()->>'email'` and the provider (from `app_metadata`) to the export.
5. **[M5 prep] Remote lists can empty the safety defaults.** `sanitizeConfig` lets the remote `blocked_apps` / `payment_apps` *replace* the built-in lists, so an empty or wrong server list removes them. When M5 fills these lists, merge the remote values with a built-in minimum that can't be removed, the same way `limits` are clamped.
6. **[Tests] Small SQL test gaps.** `m1_core_rls.sql` doesn't try `insert into consents (user_id = B)` as A, or `update profiles … where id = B` as A. RLS covers both; add them for completeness.

## Questions for the owner (product decisions only)
Already in QUESTIONS.md (2–4): legal text review and contact email, publishing the policy on a website, minimum age. Nothing new.

## Commands run and results
| Command | Result |
|---|---|
| `npx tsc --noEmit` | pass |
| `npm run lint` (max-warnings 0) | pass |
| `npx jest` | 117/117 pass (14 suites) |
| `npx playwright test` (web build, fake backend) | 15/15 pass |
| `bash scripts/test-db.sh` | both migrations applied; debug_reports 7/7; m1 core: all 42 checks pass |
| `npx -y deno check remote-config/index.ts delete-account/index.ts` | exit 0 |
| Secret scan of `git log --all -p` (Google/OpenAI/Anthropic keys, JWTs, `sbp_`, `expo_`, `GOCSPX-`, Notion tokens, private keys) + committed file names | clean (only `.env.example`) |
| Pricing/paywall grep on the M1 diff | none (only `price_table` cost-estimate data and safety wording) |
