# Review M7 round 2
Verdict: CHANGES_REQUESTED

Branch `m7-usage-analytics` @ 35c2f68, compared with the round-1 review commit d94c64c. I checked every round-1 item, the owner answers relayed by the watcher (QUESTIONS 21 and 22), and the in-place edits to the two migrations.

Everything from round 1 is fixed or acceptably handled. One new MUST item blocks PASS: the crash-reporting start-up was added twice in the Gate, and the second copy skips the analytics-off check the owner asked for. It is a one-line fix.

## Requirement matrix
| ID | Status | Evidence (file:line / test) | Note |
|---|---|---|---|
| USE-1 | ✅ Met | unchanged loop records; `src/app/index.tsx:248-250` practice runs now counted; `tests/harness/usage.test.ts` | |
| USE-2 | ✅ Met | `src/app/usage.tsx:114-118` (price note), `src/usage/prices.ts` (`note`, defaults labelled unverified), `src/usage/store.ts` `clearUsage` + `src/backend/AuthProvider.tsx:95-98` (cleared on sign-out); `tests/unit/usage.test.ts` | QUESTIONS 21 handled: seed has `"verified": false` and a note (`m7_analytics.sql` check); HUMAN-TODO 20 |
| ANL-1 | ✅ Met | `src/analytics/events.ts:78-106` (secret commands never sent, number words, spelled-out addresses); `tests/unit/analytics.test.ts` | Re-attack results below |
| ANL-2 | ✅ Met | `admin.success_rate_daily.never_finished` (`20261219000100_admin_views.sql:43-44`), ADMIN-QUERIES note | |
| ANL-3 | ⚠️ Partial | `src/crash/scrub.ts` (allow-list, URL → host, routes allow-listed), `src/crash/sentry.ts` (`allowed` gate, native test crash), `src/app/_layout.tsx:54-63` | MUST-1 |
| PRIV-1 | ✅ Met | unchanged + usage book cleared on sign-out | |
| PRIV-2 | ✅ Met | unchanged | |
| PRIV-3 | ✅ Met | `docs/legal/privacy-policy.md:10,42,46,50` and `src/legal/texts.generated.ts` (bundle in sync: `tests/unit/legal.test.ts` green), `src/app/settings.tsx:55,165-168` | Read as a user would, the texts now match what is collected: names and message words are shared under Help improve; secret and payment commands are never sent; crash reports start after consent; native crashes are cleaned less strictly. Still DRAFT |

## Round-1 items
- **MUST-1 (privacy texts): fixed.** Policy line 50 now says "except inside command text you chose to share with Help improve". Row 42 and the Settings switch and confirmation text say names and message words are included, numbers (also spelled out) and addresses are removed, and secret or payment commands are not sent. The crash paragraph (:46) now claims only what the scrubber does, and says native crashes are less strictly cleaned. `legal:build` output is in sync.
- **SHOULD-1 (crash scrubber): fixed.** Of my round-1 attack strings, only the safe parts now survive: McKenzie/DeSouza/RahulSharma, rahul.sharma, rahul_s, Rahul$Sharma, Rahul_Sharma_resume.pdf and URL paths all become "…" or the host only. Navigation routes outside the app's own route names become `/…`. Remaining edge case: a name glued to an error-class suffix still passes (`McKenzieError`, `java.lang.IllegalStateException: RahulError`, `RahulSharmaException`). Real error messages don't do this; this is a documented limit along with the "Will" case. Acceptable.
- **SHOULD-2 (native crashes): acceptable while no DSN is set.** The developer kept Sentry's server-side scrubbing (HUMAN-TODO 19), added a Debug "Native test crash" button and phone step 114, and the privacy text now admits the weaker native cleaning. Condition: do not set the DSN for production until step 114 shows a clean native report (the gate is already in HUMAN-TODO 19 and DECISIONS).
- **SHOULD-3 (command-text scrubber): fixed.**
  - Commands mentioning a PIN, OTP, password, code, Aadhaar or UPI id return `null`.
  - Number words become `#`: "at seven", "ek baje" and "twenty-five" all do.
  - "ravi.k at gmail dot com" becomes `[address]`.
  - Residual misses, acceptable because the user opted in: "my login is abc", the obfuscated "passw0rd", and "ravi dot k at gmail dot com", where "ravi dot" survives.
  - Over-blocking ("pin this chat", "code review") means some ordinary commands are not shared. That is the safe direction.
- **SHOULD-4 (before consent): fixed in intent.** Sentry starts from the Gate only when `consent === 'given'`, and `beforeSend` returns null while `analytics_enabled` is false (test `crash.test.ts:163-165`). However, the start-up code is duplicated; see MUST-1.
- **SHOULD-5 (practice runs counted): fixed.** They are counted in the usage book only, not sent as analytics. Fine.
- **SHOULD-6 (usage book on sign-out): fixed.** `clearUsage` is called on sign-out and tested.
- **SHOULD-7 (never-finished tasks): fixed.** `never_finished` column (older than 1 hour) plus a note in ADMIN-QUERIES.
- **Migrations edited in place:** this is safe *only because* neither M7 migration has been applied anywhere persistent (STATUS: "not yet on the hosted project"; local tests start a fresh database each time). The orchestrator must check `supabase migration list` before `db push`. If `20261219000000` or `20261219000100` already shows as applied on the hosted project, the edits would be silently skipped and a new migration is needed. Both changes are idempotent anyway (`create or replace view`, `update … set value`).

## MUST fix (blocks PASS)
1. **[ANL-3 / QUESTIONS 22] Crash reporting is started twice, and the second call skips the analytics-off gate.** The location is `src/app/_layout.tsx:54-63`:
   ```ts
   useEffect(() => { if (consent === 'given') initCrashReporting(analyticsAllowed); }, [consent]);
   // ANL-3: crash reporting starts only after ...
   useEffect(() => { if (consent === 'given') initCrashReporting(); }, [consent]);
   ```
   The second effect is a leftover. It is harmless only while the first call succeeds. If the first `Sentry.init` throws, `started` stays false and the second effect initialises Sentry with `allowed = () => true`. Events would then be sent even with analytics off, which breaks the owner's Q22 answer. It is also dead or duplicate code with a duplicated comment. **Done looks like:** keep only the `initCrashReporting(analyticsAllowed)` effect. Ideally also make `allowed` a required parameter of `initCrashReporting` (no default `() => true`), so an ungated call cannot compile.

## SHOULD fix (doesn't block)
1. **[ANL-3 / OSS-7, for M9] Analytics-off does not stop native crash reports.** `beforeSend` only filters JS events, so native crash reports still go out. Also, `analyticsAllowed()` returns true until the profile flags have been read. `docs/architecture/analytics.md` ("Every event is dropped while … `analytics_enabled` is false") and DECISIONS M7 r2 SHOULD-4 over-claim this. When the M9 switch ships, do two things: call `Sentry.close()` (which stops the native SDK) when analytics turns off, and don't initialise Sentry at launch when the cached flag says off. Until then, add "JS events only" to the doc sentence.
2. **[ANL-3] No test covers the Gate wiring.** Nothing checks that crash reporting starts only after consent and only with the gate. A small unit test or extracted helper (e.g. `startCrashReportingIfConsented(consent)`) would have caught MUST-1.

## Questions for the owner (product decisions only)
- None new. QUESTIONS 21 and 22 were answered by the watcher on the owner's behalf; the owner may revisit them at the phone check.

## Commands run and results
- `npx tsc --noEmit`: exit 0. `npm run lint`: exit 0.
- `npm test` (GEMINI_API_KEY set): **1,708 passed**, exit 0. This includes the legal-bundle sync test.
- `npm run test:web`: **75 passed**, exit 0.
- `npm run test:db`: debug_reports 7/7, M1, M3 and M7 (including the new "price table labelled as unverified estimates" check): all passed, exit 0.
- `./gradlew :seedha-agent:testDebugUnitTest --rerun-tasks`: **87/87**, BUILD SUCCESSFUL.
- I re-ran my scratch Jest attack (outside the repo, not committed) on `scrubText` / `scrubEvent` / `scrubBreadcrumb` / `scrubCommandText`: my 23 round-1 strings plus 26 new ones. Results are summarised above.
- The diff adds no secrets and no app-name strings. The commit is tagged `[ota]`; correct, since no new native dependency was added (`Sentry.nativeCrash` uses the existing SDK).
