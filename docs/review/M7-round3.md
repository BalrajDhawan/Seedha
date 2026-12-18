# Review M7 round 3
Verdict: PASS

Branch `m7-usage-analytics` @ e5ba32a (one commit since f9229eb). Scope: the round-2 MUST-1 and SHOULD-1 fixes (how crash reporting starts and stops), checked against the owner's QUESTIONS 22 answer: no crash reports before consent, and none while analytics is off.

## Requirement matrix
| ID | Status | Evidence (file:line / test) | Note |
|---|---|---|---|
| USE-1 | ✅ Met | unchanged since round 2 | |
| USE-2 | ✅ Met | unchanged since round 2 | |
| ANL-1 | ✅ Met | `src/analytics/client.ts:22-55` (saved switches `analytics.flags.v1`, change listeners, `analyticsKnownOn`) | Queue / rows unchanged |
| ANL-2 | ✅ Met | unchanged since round 2 | |
| ANL-3 | ✅ Met | `src/crash/sentry.ts:56-103` (`initCrashReporting(allowed)` required, refuses when `allowed()` is false; `stopCrashReporting` → `close()`; `syncCrashReporting`), `src/app/_layout.tsx:54-64` (single caller); `tests/unit/crash.test.ts` "starting and stopping crash reporting" (5 tests incl. source scan + `@ts-expect-error`) | Native same-run stop after `close()` not proven; documented exactly (analytics.md, DECISIONS r3, checklist 116) |
| PRIV-1..3 | ✅ Met | unchanged since round 2 | |

## Round-2 items
- **MUST-1: fixed.** The duplicate effect is gone, and `_layout.tsx` has exactly one `syncCrashReporting({ consentGiven: consent === 'given', analyticsOn: analyticsKnownOn })`, re-run on every consent or switch change.
  - `initCrashReporting` has no default for `allowed`. `tsconfig.json` includes `tests/**`, so the test's `@ts-expect-error` is enforced by `tsc`.
  - `initCrashReporting` also refuses to start when `allowed()` is false.
  - A source-scan test fails if any other file in `src/` calls `initCrashReporting(` or `syncCrashReporting(`.
- **SHOULD-1 (analytics off and native reports): handled.**
  - The switches are saved on the phone, so a launch with analytics off never starts Sentry.
  - "Unknown" counts as off (`analyticsKnownOn` needs `=== true`).
  - Switching off calls `close()`, and `beforeSend` re-checks every event.
  - The docs state the gap exactly: whether native reports stop in the same run after `close()` is not verified, and will be checked with the M9 switch. Checklist step 116 covers the next-launch case.
- **SHOULD-2 (a test for how crash reporting starts): done** (the tests listed under MUST-1).

## What I tried to break
- **Other ways Sentry could start:**
  - No other file imports `@sentry/react-native` (grep of `src`, `app.config.ts`).
  - Nothing runs at import time: `sentry.ts` only defines `loadSdk`; `require` runs inside `initCrashReporting`.
  - There is no Sentry error boundary or `Sentry.wrap`.
  - The SDK's Android manifest sets `io.sentry.auto-init=false`, and no Sentry config plugin is used, so the native SDK never starts by itself.
  - The Debug test-crash buttons need `started && sdk`, so they do nothing while reporting is off.
- **Flags unknown or not yet loaded:** crash reporting stays off. With no saved copy and no network it stays off for the whole session. That is the safe direction, at the cost of missing crashes on offline first launches; accepted.
- **Saved flags from a previous account:**
  - Sign-out sends `SIGNED_OUT`, which calls `setFlags(null)`. That removes the saved copy and fires the listener, so `analyticsKnownOn()` becomes false and crash reporting stops.
  - Consent is tracked per user (`AuthProvider.tsx:57`, `consentFor.userId === userId`), so the next account must accept again before anything starts.
  - "Delete my account" clears everything.
- **Race between consent and flags:** both are inputs to the same effect. Whichever arrives second triggers `syncCrashReporting`, and both must be true. Effect order between `loadSavedFlags` and the server refresh doesn't matter: the saved copy never overwrites a fresh server value (`flagsCache === null` guard).
- **Off, then on again in one run:** `stopCrashReporting` resets `started`, and a later sync initialises again. That is fine.

## MUST fix (blocks PASS)
None.

## SHOULD fix (doesn't block)
1. **Saved switches are not tied to an account.** `analytics.flags.v1` holds no user id. If the session changes to another account without a `SIGNED_OUT` event (e.g. a sign-in link opened while signed in), the previous account's "on" is used until the profile is fetched. The new account must still accept consent first, so the window is tiny. Store `{ userId, flags }` and ignore it when the user differs. Worth doing with the M9 switch.
2. **`sentryOptions(dsn, allowed = () => true)`** (`src/crash/sentry.ts:23`) still has a permissive default. It is only called with an explicit check today, but removing the default would make the "required check" rule hold everywhere.
3. **For M9:** verify on a phone that a native crash after `close()` in the same run is not reported (DECISIONS r3). If it is, build the native-side stop then.

## Questions for the owner (product decisions only)
None.

## Commands run and results
- `npx tsc --noEmit`: exit 0 (enforces the `@ts-expect-error`). `npm run lint`: exit 0.
- `npm test` (GEMINI_API_KEY set): **1,713 passed**, exit 0.
- `npm run test:web`: **75 passed**, exit 0.
- Not re-run: `test:db` and the Kotlin JVM tests, because this round changes no SQL or Kotlin (`git diff f9229eb..e5ba32a --stat`: src/analytics, src/app/_layout, src/crash, tests, docs). Both passed in round 2 (all DB checks; 87/87 Kotlin).
- Commit tagged `[ota]`, which is correct because nothing native changed. The diff adds no secrets and no app-name strings.
