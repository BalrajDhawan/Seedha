# Usage, analytics and crash reports (M7)

**In short:** Every AI request of a task is counted (provider, model, the provider's own token numbers, time
taken). The phone keeps its own usage book for the **My usage** screen (today / last 7 days / all time, per AI
provider, with a rough guess of what the AI provider may charge). The server gets one row per task and per AI
request — numbers and names of apps / models only, never what was on screen — through an offline-safe queue
that can never slow down or break a task. The owner reads the totals with saved SQL views. Crashes go to Sentry
only when the build has a Sentry address, after a scrubber has removed anything personal.

**M9 (OSS-7):** the "What we collect" screen lists exactly what is sent and has **one switch** that turns off
usage numbers **and** crash reports at once; the saved setting now belongs to one account.

Requirements: USE-1, USE-2, ANL-1, ANL-2, ANL-3, OSS-7 (and OSS-5: builds without analytics). Data model: [`../diagrams/data-model.drawio`](../diagrams/data-model.drawio).

## USE-1 — token tracking (`src/agent/loop.ts`)
- Each answer from the AI adds an `AiCallRecord { provider, model, inputTokens, outputTokens, latencyMs, at }` to
  `TaskResult.aiCalls`; `TaskResult.usage` is the total for the task. Token numbers come from the provider's own
  response (`usageMetadata` / `usage`; see `ai-providers.md`); `latencyMs` is measured by the provider class.
  A call that fails reports no tokens and is not listed.
- Harness test `tests/harness/usage.test.ts`: for every user story, one record per AI answer and the totals match.

## USE-2 — My usage (`src/usage/`, `src/app/usage.tsx`)
- `store.ts`: a usage book in AsyncStorage (`usage.book.v1`): per local calendar day → provider → model → counts
  (tasks, done, AI calls, input / output tokens), plus all-time totals. Day buckets older than 400 days are pruned.
  Only numbers and AI names. Cleared on sign-out (the next account on the phone starts from zero) and by "Delete
  my account". "Practice with your AI" runs (dev / preview builds) count here too, but are not sent as analytics.
- `prices.ts`: the price table from remote config `price_table` (USD per million tokens, per provider default and
  per model; `included_in_plan` for the ChatGPT plan), validated value by value over rough built-in defaults; a
  table in another currency replaces the defaults. `estimateCost` + `formatEstimate` ("about $0.42", "less than
  $0.01", "included in your plan", "no price known").
- The screen says plainly that this is **a rough estimate of what the user's AI provider may charge**, and that
  the app is free and never charges anything (DECISIONS M7). No purchase / upgrade UI anywhere.

## ANL-1 — backend events (`src/analytics/`)
| File | Role |
|---|---|
| `events.ts` | Pure row builders: `taskStartRow` ("running"), `taskEndRow` (outcome, failure category, steps, duration, real tokens, provider / model, first quick action, app packages seen — own app left out, max 20 —, app version, prompt version), `aiCallRows`, `scrubCommandText`, `SETUP_STEPS` |
| `queue.ts` | `AnalyticsQueue`: AsyncStorage outbox (`analytics.queue.v1`), serialised, coalesced by task / step, max 300 rows, max 7 days old, back-off 30 s → 30 min; tasks before their AI calls; 4xx = drop (one by one so a bad row can't sink a batch), offline / 5xx / 401 / 429 = retry. Reads the user's `analytics_enabled` / `share_command_text` before every send |
| `client.ts` | Wiring: `supabaseSender` (upserts: `tasks` on `id`, `ai_calls` and `setup_events` ignoring duplicates), `startAnalytics` (flush at launch, when the app comes to the front, after sign-in), `startTaskTracking` (home screen: start row, then finish → usage book + end row + AI calls), `trackSetupStep` (once per account and step) |

- **Never sent:** screen text, the AI's messages or summary, tool arguments (names, messages, numbers, queries),
  codes, money amounts, keys. Proven by `tests/harness/usage.test.ts` (every story's rows vs. every text on the
  screens it visited) and `tests/unit/analytics.test.ts`.
- **Command text** only when "Help improve" is on (Settings → Privacy; `profiles.share_command_text`, logged as a
  `command_text` consent). Names and the words of a message **are** shared (the switch and the privacy policy say
  so); removed: digits and number words (English / Hindi) → `#`, e-mail / UPI-style / spelled-out ("at … dot com")
  addresses → `[address]`, keys. Never sent at all: payment commands and commands that mention a secret
  (password, PIN, OTP / code, CVV, card / account number…). The server strips it without the opt-in too, and deletes stored text on opt-out (M1 triggers).
- **Analytics off** (`profiles.analytics_enabled = false`; the switch is on "What we collect", OSS-7 below): the
  app drops its queue, and the server silently skips new rows (BEFORE INSERT trigger) as a backstop.
- **Failures never affect tasks:** every call is fire-and-forget, every method catches everything; tested with a
  broken store and sender. A task row is written even when the phone is offline (sent later).
- Export (`export_my_data`) includes the user's tasks, AI calls and setup steps; account deletion cascades.

## ANL-2 — admin view (`supabase/migrations/20261219000100_admin_views.sql`, `../ADMIN-QUERIES.md`)
Views in schema `admin` (not exposed by the Data API; no rights for `anon` / `authenticated`; `service_role` may
read): daily active users, tasks per user, success rate per day, tokens per day, top failing apps, failure
categories, quick actions, setup funnel. The funnel uses `setup_events` (first time each ONB-2 step is ✓ —
`src/permissions/usePermissionStates.ts`, the checklist screen, `SetupProvider.markDone`, home when an AI is
connected) plus profiles, consents and tasks. No admin UI in the app.

## ANL-3 — crash reporting (`src/crash/`)
- `sentry.ts`: the root layout calls `syncCrashReporting` whenever consent or the account's switches change. It
  starts Sentry only when the signed-in user accepted the current consent (which names crash reports) **and** the
  account's `analytics_enabled` is known to be on — from the copy saved on the phone (`analytics.flags.v1`) or the
  server; unknown = off (QUESTIONS 22, owner-agreed). Since M9 the saved copy is `analytics.flags.v2` = the switches
  **with the account id** (`src/analytics/flags.ts`, carried forward 47): another account's saved "on" never
  applies; the M7 copy without an id is dropped (unknown until the server answers once). `initCrashReporting(allowed)` needs the check as a required
  argument, and `beforeSend` re-checks it for every event. When analytics goes off, `stopCrashReporting()` calls
  `Sentry.close()`; the React Native SDK documents that this also closes the native Android SDK, but that native
  reports really stop after `close()` in the same run is **not verified on a phone yet** (checked with the M9 switch; checklist step 116 covers the next-launch case). On
  the next launch nothing is started while the saved setting says off. It does nothing unless
  `EXPO_PUBLIC_SENTRY_DSN` holds a well-formed https DSN (set as an EAS environment variable, never committed).
  The SDK is loaded only then. Options: no default PII, no screenshots, no view hierarchy (both would show screen
  text), no tracing, no failed-request capture, 30 breadcrumbs, environment = build profile, release = version.
- `scrub.ts` (`beforeSend` / `beforeBreadcrumb`): drops `user`, `extra`, request bodies / headers / cookies,
  local variables, all contexts except app / device / os / runtime (and their name / id / locale fields), console /
  touch / input breadcrumbs; URLs keep only scheme + host (path → `/…`, no query), navigation paths only when
  every segment is one of the app's own route names (else `/…`); in every remaining text: quoted text → `[text]`,
  digits → `#`, addresses → `[address]`, keys redacted, and every word that is not on a short list of common
  error-message words, an error class name (`TypeError`, `java.lang.IllegalStateException`) or one of our failure
  categories (`AI_NETWORK`) → `…` — so CamelCase, dotted, underscore and file-name tokens ("RahulSharma",
  "rahul.sharma", "Rahul_Sharma_resume.pdf") go too; a text that shows money is removed whole. Limit: a name that
  is also a common word on the list (e.g. "Will") is kept. Stack frames keep our code's file and function names.
  Tests: `tests/unit/crash.test.ts` (incl. the review's attack strings).
- **Native crashes** (Kotlin / Java) are caught by the same SDK (autolinked Android module, `[native]`), but they
  do not pass through the JS scrubber. Our native code never puts screen text into exception messages; as a
  backstop the Sentry project's server-side data scrubbing must be switched on (HUMAN-TODO 19), and the Debug
  screen's "Native test crash" lets the owner check a real native report (phone checklist step 114). A native
  `beforeSend` would need our own native SDK initialisation instead of the React Native SDK's (DECISIONS M7 r2). Source-map /
  ProGuard upload (the Sentry Expo config plugin + `SENTRY_AUTH_TOKEN`) is not set up yet: stack traces of release
  builds are minified until then.
- Debug reports (M0) are unchanged: dev / preview builds and allow-listed accounts only.

## OSS-7 — "What we collect" (`src/app/collect.tsx`, M9)
- **The list** comes from `src/analytics/whatWeCollect.ts` (data, next to the row builders): sent only while the
  switch is on — usage numbers per task, each AI request, setup steps, crash reports, and command text (only with
  "Help improve" too); always kept — account, consent records, the device row (install id, platform, maker / model, Android
  and app version, last opened — all its columns are checked by the test too); never collected — screen
  contents, AI keys, passwords / codes / payment details, voice, contacts / location / files, names and messages
  (except inside opted-in command text). `tests/unit/openSource.test.ts` fails if a column the app sends
  (`tasks`, `ai_calls`, `setup_events`) is missing from the list, or if the privacy policy loses the switch.
- **One switch:** "Send usage numbers and crash reports". `src/analytics/switch.ts`:
  - **Off** acts on the phone first, before any network: the switch is saved for this account as off
    (`pending` until the server confirms), `stopCrashReporting()` runs at once (`Sentry.close()`), and the queue
    is cleared. Then `profiles.analytics_enabled = false` is saved and a consent record (kind `analytics`,
    migration `20261221000000_m9_analytics_consent.sql`) is logged. Offline: stays off on the phone; every
    later flags read first retries saving "off" on the server — the same two requests, profile **and** consent
    record (review M9-round1 MUST-1) — and the server's older "on" never overrides it.
  - **On** is saved on the server first (fails = stays off); crash reporting then starts again through the root
    layout's `syncCrashReporting` (consent still required).
- **Reachable** from Settings → Privacy, from the consent screen (also before accepting — `gate.ts`
  `BEFORE_CONSENT`), during first-run setup, signed out (information only) and while "Update needed" shows.
- **Builds without analytics (OSS-5):** `EXPO_PUBLIC_ANALYTICS=off` at build time → no queue
  (`getAnalyticsQueue()` = null), `analyticsKnownOn()` always false (so no crash reports), and the screen says so.
  Self-hosters' rows otherwise go to their own Supabase project (`../SELF-HOSTING.md`).
- Tests: `tests/unit/openSource.test.ts` (per-account saved setting, pending off, switch order, list vs. rows,
  routes), `e2e/web/collect.spec.ts` (screen, switch, consent link), `supabase/tests/m9_analytics_consent.sql`.
