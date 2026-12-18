# Review M7 round 1
Verdict: CHANGES_REQUESTED

Branch `m7-usage-analytics` @ 79cebe8, base main 047e1ba. Scope: USE-1, USE-2, ANL-1, ANL-2, ANL-3, plus PRIV-1..3 where M7 changes what is collected.

The code is in good shape: the rows are numbers only, the queue is robust, RLS and the admin schema hold up, and every suite is green. One MUST item blocks PASS: the privacy-policy draft (shown in the app) makes a promise the "Help improve" feature breaks. The crash scrubber has gaps that must be closed before a Sentry DSN is set. They are SHOULD items for now because no build sends anything yet.

## Requirement matrix
| ID | Status | Evidence (file:line / test) | Note |
|---|---|---|---|
| USE-1 | ✅ Met | `src/agent/loop.ts:375-382` (one `AiCallRecord` per answered call, provider's own `usage`, `latencyMs`), `TaskResult.aiCalls`/`usage` totals; `tests/harness/usage.test.ts` (every story: records = provider calls, sums = totals) | Dev-only "AI practice" runs (`src/app/index.tsx:244-246`) are not counted (SHOULD-5) |
| USE-2 | ✅ Met | `src/app/usage.tsx` (Today / Last 7 days / All time, per provider + model, estimate note :107-115), `src/usage/store.ts`, `src/usage/prices.ts` (validated `price_table`), `src/config/remoteConfig.ts` (`sanitizePriceTable`); `tests/unit/usage.test.ts`, `e2e/web/usage.spec.ts` | "This week" shown as "Last 7 days" (DECISIONS M7, acceptable). The cost-estimate reading in DECISIONS is accepted: it estimates the user's own provider bill, the screen says the app is free, and there is no buy/upgrade/credit UI (grep clean) |
| ANL-1 | ✅ Met | `src/analytics/events.ts` (rows: counts, `shortId`, package-name pattern, typed `failure_category`), `queue.ts`, `client.ts:120-158`; `tests/unit/analytics.test.ts`, `tests/harness/usage.test.ts` (rows vs every visited screen text and tool arg), `supabase/tests/m7_analytics.sql` | Command text only with opt-in, fail-closed on the client (`client.ts:136`), stripped again by the server trigger; payment commands never sent. Scrubber gaps → SHOULD-3 |
| ANL-2 | ✅ Met | `supabase/migrations/20261219000100_admin_views.sql` (DAU, tasks/user, success rate, tokens/day, top failing apps, failure categories, quick actions, setup funnel); `setup_events` + tracking in `permissions.tsx`, `usePermissionStates.ts`, `SetupProvider.tsx`, `index.tsx`; `m7_analytics.sql` checks every view's numbers and that `anon`/`authenticated` are denied | No view selects `command_text` |
| ANL-3 | ✅ Met (with SHOULDs) | `src/crash/sentry.ts` (off without a well-formed DSN; no PII / screenshot / view hierarchy / tracing), `src/crash/scrub.ts`; `tests/unit/crash.test.ts` | No DSN committed (`.env.example` empty). Scrubber gaps (SHOULD-1) and native crashes relying on server-side scrubbing (SHOULD-2) must be closed before HUMAN-TODO 19 is done |
| PRIV-1 | ✅ Met | `src/backend/account.ts:32` `AsyncStorage.clear()` wipes the queue and usage book; `registerLocalWiper` hooks in `client.ts:63,180`; cascade FKs on `setup_events`; `m7_analytics.sql` (cascade checks) | |
| PRIV-2 | ✅ Met | `export_my_data()` in `20261219000000_m7_analytics.sql` adds `setup_events` (tasks / ai_calls already in); `m7_analytics.sql` export checks | |
| PRIV-3 | ⚠️ Partial | `docs/legal/privacy-policy.md:50` vs the Help-improve design | MUST-1 |

## MUST fix (blocks PASS)
1. **[PRIV-3 / ANL-1] The privacy policy promises something that "Help improve" breaks.** `docs/legal/privacy-policy.md:50` (also in `src/legal/texts.generated.ts`, shown in the app) says: "We **never** store: … the names of people you contact, or your messages." But with "Help improve" on, `scrubCommandText` keeps names and message words by design (DECISIONS M7: "Names in the command stay"). For example, "text Ravi I'll be late" is stored with "Ravi" and the message words. Row :42 and the Settings switch text (`src/app/settings.tsx:165`) only mention that numbers and addresses are removed. A privacy text must not over-promise, even as a draft, because it is in the app now and users consent to it. **Done looks like:** line 50 says "…except inside command text you chose to share with Help improve". Row :42 and the Settings switch description say plainly that names and the words of messages in your commands are shared. `npm run legal:build` regenerates `texts.generated.ts`, and the legal-bundle test stays green. Also soften the crash-report sentence at :46 ("names … are removed") to match what the scrubber really does, or fix SHOULD-1 first.

## SHOULD fix (doesn't block)
1. **[ANL-3] Gaps in the crash scrubber (`src/crash/scrub.ts:48-49,62-67`).** I checked these with a scratch Jest run against the real functions:
   - `codeLike` lets these through: CamelCase names (`"Failed to send to McKenzie and DeSouza"` stays unchanged, and so does `"RahulSharma not found"`), dotted names (`"TypeError: rahul.sharma is not a function"`), and underscore or `$` tokens (`rahul_s`, `Rahul$Sharma`, file name `Rahul_Sharma_resume.pdf`).
   - URL paths are kept as they are, so `https://example.com/u/MomPhone/RahulSharma` and `https://example.com/reset/abcdefTOKENxyz/confirm` both survive, and so does the navigation breadcrumb `to: '/x/Rahul'`.
   - Only digits in the path are masked.

   Fix before HUMAN-TODO 19 (DSN) is done. Options: keep tokens only if they match stack-frame function names or a known identifier list; mask path segments that are not on an allow-list; make `codeLike` stricter (e.g. require a lower→Upper hump after ≥2 lowercase letters, or a `_`/`.` together with a lowercase-first identifier). Then add these strings to `tests/unit/crash.test.ts`. `docs/architecture/analytics.md:65` ("names like 'Mom' never pass") over-claims until then.
2. **[ANL-3] Native crashes skip the JS scrubber.** CLAUDE.md asks for "Sentry with PII scrubbing". With the DSN unset nothing is sent, and HUMAN-TODO 19 step 3 (server-side scrubbers) is a reasonable backstop. I checked: the Kotlin code builds no exception messages from screen text (`grep throw` finds only `Exceptions.ReactContextLost`). I accept this for now. Before the DSN goes live, consider a native `beforeSend` hook (Sentry Android `OptionsConfiguration` via the module or config plugin), or at least make the phone checklist step check a forced native crash.
3. **[ANL-1] Command-text scrubber (`src/analytics/events.ts:80-85`).**
   - Spelled-out numbers pass: `"Text Ravi my PIN is four two nine one"` and `"tell Ravi the code is one two three four"` are kept as they are.
   - Passwords pass: `"Tell Ravi my password is hunter2abc"` becomes `"…hunter#abc"`.
   - Dotted e-mail-like text passes: `"mail ravi.k at gmail dot com"`.

   The Settings text promises "Numbers … are removed". Suggest: never send command text that mentions a secret (password / PIN / OTP / CVV / code, in the same spirit as SAFE-4, like payment commands), and map number words (English plus common Hindi) to `#`.
4. **[ANL-3 / ONB-3] Crash reporting starts before consent.** `initCrashReporting()` runs at module load (`src/app/_layout.tsx:20`), before sign-in and the consent screen that mentions crash reports. The legal basis in the draft is legitimate interest, so this is not wrong. It belongs with QUESTIONS 22, though: decide whether reports start only after consent, or whether the policy says reports may be sent before sign-in.
5. **[USE-1] AI practice runs are not counted.** `src/app/index.tsx:244-246` (dev/preview builds only) spends real provider tokens but calls neither `startTaskTracking` nor `recordTaskUsage`. Count them in the usage book at least.
6. **[USE-2] The usage book belongs to the phone, not the account.** `usage.book.v1` survives sign-out, so a second account on the same phone sees the first person's counts. It is numbers only, but either clear it on sign-out or say "on this phone" on the screen (the screen already says "Counted on this phone", so documenting it in `analytics.md` may be enough).
7. **[ANL-1] Rows can get stuck as "running".** A start row sent while analytics was on stays `running` forever if analytics is switched off before the end row (the trigger skips the upsert). That is harmless, but the admin views ignore `running` rows, so add a note in `ADMIN-QUERIES.md`.

## Questions for the owner (product decisions only)
- QUESTIONS 21 (check the token prices) and 22 (analytics switch also stops crash reports; recommended yes) are still open. Please also decide SHOULD-4: may crash reports be sent before the consent screen has been accepted?

## Commands run and results
- `npx tsc --noEmit`: exit 0.
- `npm run lint`: exit 0 (0 warnings).
- `npm test` (GEMINI_API_KEY set): 32 suites, **1,689 passed**, exit 0.
- `npm run test:web`: **75 passed**, exit 0.
- `npm run test:db` (supabase/postgres 17 image): debug_reports 7/7, M1 core, M3, **M7 analytics: all checks passed**, exit 0. This covers running → finished upsert, cross-user upsert refused, AI-call RLS, analytics-off trigger, opt-out deleting command text even with analytics off, export, cascade, every admin view, and admin schema closed to `anon`/`authenticated`.
- `npm run prebuild:android` and `./gradlew :seedha-agent:testDebugUnitTest`: **87/87**, 0 failures, BUILD SUCCESSFUL. I did not re-run `:app:assembleDebug`; the developer reports it passes with the Sentry SDK.
- Scratch Jest run (outside the repo, not committed) of the real `scrubText` / `scrubEvent` / `scrubBreadcrumb` / `scrubCommandText` against attack strings. Results are in SHOULD-1 and SHOULD-3. Keys (`AIza…`, `sk-proj-…`, JWT bearer), `?key=` query strings, quoted text, digits, `₹`/`USD` money, Devanagari, `user`/`extra`/`vars` and `device.name` were all removed correctly.
- I grepped the diff for secrets (AIza/sk-/JWT/real DSN/tokens): only placeholders (`https://abc123@o123.ingest.sentry.io/456` in HUMAN-TODO, test fixtures). `.env.example` has `EXPO_PUBLIC_SENTRY_DSN=` empty. The new dependency `@sentry/react-native` is MIT.
- App name: no "Seedha" in new src/tests/supabase strings (`brand.displayName` is used).
- Commit tags: all 7 M7 commits carry `[ota]` or `[native]`. Sentry is correctly `[native]`.
- Docs: `analytics.md`, `backend.md`, `app.md`, `folder-map.md`, `tech-stack.md`, `testing.md`, `ADMIN-QUERIES.md`, data-model + architecture diagrams (drawio + png), DECISIONS, QUESTIONS 21–22, HUMAN-TODO 19, TRACEABILITY rows USE-1..ANL-3 and PRIV-2 are all present and match the code (except the over-claims noted in MUST-1 and SHOULD-1). The consent version was bumped to 2026-12-19 and the consent text matches what is collected. Legal texts are still marked DRAFT.
