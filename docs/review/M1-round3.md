# Review M1 round 3
Verdict: PASS

Branch `m1-accounts`, commits `7f4d87d..a7f4688` (after review commit `97b8664`). This round adds owner-requested edits after the round-2 PASS, the two round-2 SHOULDs, an emailed-link sign-in path (`/auth-callback`), the EAS environment mapping and the next-session handoff. Accepted blockers are unchanged: no live deploy, functions tested at handler level, legal texts still DRAFT.

## Security of the new `/auth-callback` route
| Question | Finding |
|---|---|
| Login CSRF: can a crafted `phoneagent://auth-callback?code=X` sign the victim into an attacker's account? | **No.** `completeOAuthRedirect` → `exchangeCodeForSession(code, {flowId})` sends the code with the **PKCE verifier stored on this phone**. An attacker's code is bound to the challenge from the attacker's own verifier, so GoTrue rejects the exchange. With no verifier stored, auth-js fails locally. `sb_flow_id` only selects which local verifier to use (auth-js validates its format) and gives the attacker nothing. A victim's own code can't be redeemed elsewhere, which is the round-2 interception fix. |
| Tokens via the route | Refused. The route rebuilds the URL from query params only, so fragments are ignored and you get `no_code`. Tokens in the query hit `parseAuthCallback`'s `tokens_in_url` refusal. No code path calls `auth.setSession`. |
| Loops / crashes | None found. The effect re-runs on params identity changes, but `exchanges` (keyed by code) returns the same promise, so there is no second network call. A cached rejection re-sets the same error string, which React skips. Array-valued params are filtered (`typeof v === 'string'`). The `error`/`error_description` path shows a message and a link back. On web, a 15-second timeout replaces endless spinning. Android Google sign-in reaching both `openAuthSessionAsync` and the route is de-duplicated (unit test "exchanges each code only once"). |
| Gate exposure | Only `auth-callback` was added, and only to `PUBLIC`. Signed in without consent: not in `BEFORE_CONSENT`, so it waits, or redirects to `/consent` (tested). Signed in with consent: redirects to `/` (tested). No other screen became reachable. The route itself shows only a spinner or error, never user data. |
| Email link redirect | `emailRedirectTo` = `authRedirectUrl()` (the app scheme, or `<origin>/auth-callback` on web). The PKCE verifier is created at send time on the same phone, so the link works only there (documented trade-off). Playwright: "emailed sign-in link signs in on the same device", "link with an error shows a message". |

## Requirement matrix
| ID | Status | Evidence | Note |
|---|---|---|---|
| ONB-1 | ✅ | `src/app/auth-callback.tsx`, `src/backend/{auth,redirect,googleSignIn}.ts`, `gate.ts`; `tests/unit/accountAuth.test.ts` (redirect target, single exchange, gate cases, 6–10 digit codes); Playwright 18/18 | The device run is still pending (PHONE-CHECKLIST A2, steps 3b–3e). |
| ONB-3 | ✅ | Unchanged; gate tests extended | |
| PRIV-1 | ✅ | `NativeLoopTest.kt`: the `finally` stops the foreground service when the run is still current (generation counter); `clear()` bumps the generation, cancels, stops the service and clears prefs | Fixes round-2 SHOULD-1. A newer run's service isn't stopped by an older cancelled run. |
| PRIV-2 | ✅ | `20261217000200_export_google_profile.sql`: `name` and `picture_url` from `auth.jwt()->'user_metadata'` (the server-signed token, not client input); still security invoker; grants re-applied; 2 SQL checks (50 total) | Matches the policy's new "Google shares name, email, picture" line. |
| PRIV-3 | ⚠️ owner note | `docs/legal/*.md` (Mumbai/ap-south-1, public-app scope of the screen-text line, Google fields, India/Bengaluru with consumer carve-out), regenerated `texts.generated.ts` (staleness test passes) | Still DRAFT, pending a lawyer (HUMAN-TODO 12). The texts are consistent with the code: test builds' debug reports are disclosed, and the Google fields are now in the export. |
| Contact email | ✅ (owner decision) | `git grep` finds the address only in `src/brand.ts:18`. Legal texts use `{{CONTACT_EMAIL}}` and are filled at runtime. The handoff reads it from `brand.ts` with `sed`, so it's not duplicated | The owner chose to publish it, so that is accepted. |
| Phone checklist | ✅ | `docs/qa/PHONE-CHECKLIST.md` A2 (Google, consent, restart, sign-out, email link, export, policy) plus the proof table and pass rule | Fixes round-2 SHOULD-2. |
| EAS env mapping | ✅ | `eas.json`: `environment` per profile; `production-apk` inherits it via `extends` | |
| Handoff commands | ✅ | `docs/STATUS.md` "Handoff", `docs/HUMAN-TODO.md` | Details below. |

### Handoff check
- No secret is printed. Tokens are referenced only as `$SUPABASE_ACCESS_TOKEN` / `$SUPABASE_PROJECT_REF` in headers and flags. The anon key is shown as `<anon key>` (a public value). `SUPABASE_DB_PASSWORD` goes in the env, "never in chat".
- The allow-list SQL takes the email from `src/brand.ts` via `sed`, and the step says not to commit it anywhere else. The interpolated value comes from our own repo file (no quotes in it). `is_debug_reporter()` lowercases the JWT email, so Google or email sign-in both match.
- Function deploy flags match `supabase/config.jsonc` (`remote-config --no-verify-jwt`; `delete-account` with JWT verification).
- `eas env:set [ENVIRONMENT] --name --value --visibility plaintext --non-interactive` matches the installed eas-cli 28.4.1 help output.
- The project ref `segbxlrmspfinytjqdrw` now appears in docs. It isn't a secret: it's part of the public Supabase URL that ships in the app as `EXPO_PUBLIC_SUPABASE_URL`.

## MUST fix (blocks PASS)
None.

## SHOULD fix (doesn't block)
1. **[ONB-1] Site URL recommendation.** HUMAN-TODO 9 / handoff step 1 recommend `Site URL = phoneagent://auth-callback`. Supabase uses the Site URL as the fallback for flows the app didn't start with PKCE: dashboard "invite"/"send magic link", email-change confirmations, and links generated by `admin.generateLink`. Those can return **implicit tokens** to that address. The app refuses them, but on Android another app registered for `phoneagent://` could receive them. Prefer an `https://` page you control (e.g. the future website or GitHub Pages) as the Site URL, or at least never send dashboard/admin magic links while it points at the custom scheme. Low risk today (only the owner can trigger those flows), so this doesn't block.
2. **[Tidy] `exchanges` map.** The map in `src/backend/auth.ts` keeps every code's promise for the app's lifetime. It's harmless (one entry per sign-in), but deleting failed entries would let a retry of the same link get a fresh attempt. Today a retry shows the cached error.
3. **[Contact email coupling]** The same `contactEmail` now doubles as the debug allow-list identity (handoff step 2). If the owner later switches the public contact to a support alias, the allow-list step must keep using the personal sign-in email. A one-line note in HUMAN-TODO 5 would prevent surprises.

## Questions for the owner (product decisions only)
None new. The legal lawyer review stays open (HUMAN-TODO 12).

## Commands run and results
| Command | Result |
|---|---|
| `npx tsc --noEmit` | pass |
| `npm run lint` (max-warnings 0) | pass |
| `npx jest` | 124/124 pass |
| `npx playwright test` | 18/18 pass |
| `bash scripts/test-db.sh` | 4 migrations applied; debug_reports 7/7; m1 core 50/50 pass |
| `deno check remote-config/index.ts delete-account/index.ts` | exit 0 |
| `./gradlew :seedha-agent:compileDebugKotlin :seedha-agent:testDebugUnitTest --rerun` | BUILD SUCCESSFUL; Kotlin 19/19 |
| `eas env:set --help` (eas-cli 28.4.1) | command and flags used in the handoff exist |
| `git grep` for the contact email | only `src/brand.ts` |
| Secret scan of the round-3 diff | clean |
