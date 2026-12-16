# Status

**In plain words:** Milestone 1 (accounts & backend) is built and waiting for review. People can now sign in (Google or an emailed code), must read and accept a clear consent screen before using the app, and can export or delete all their data from Settings. The privacy policy and terms are written as drafts for you to review. The server side (database tables with strict "only your own data" rules, and two small server functions) is written and tested here, but not yet put on your real Supabase project — that needs your Supabase token. Milestone 0 passed review and still waits for its phone test (needs your Expo token).

| | |
|---|---|
| Current milestone | M1 — Accounts & backend |
| Review round | M1 round 2 (developer fixes done, waiting for reviewer). M0: PASS in round 2 · phone checkpoint 1 pending |
| Working branch | `m1-accounts` (local, from M0 HEAD; the orchestrator decides where it is pushed) |
| Blocked on owner | Expo token (APKs), Supabase project + token (deploy, live sign-in), Google OAuth client (Google sign-in), legal review — see `docs/HUMAN-TODO.md` |

## What works now (tested in the cloud)
- The app skeleton (home, settings, hidden Debug screen) — also runs in a web browser for tests.
- The Android part: reads another app's screen as a short list of elements, taps, types, scrolls, goes back/home, opens apps; shows a floating STOP pill and a "task running" notification; never types into password fields; keeps the last 20 screens for debug reports. It compiles, and the full app builds into an APK here.
- The practice ("Sandbox") app with contacts, a chat with a Send button, videos, a fake "Pay now" checkout and a login screen. It builds into an APK here.
- The "pretend phone": recorded screens of the practice app, YouTube, WhatsApp, Gmail and Settings. The real agent loop taps through them with a scripted fake AI — all scenarios pass.
- The background test (AGT-9) in both versions (JavaScript loop and native loop), ready to run on your phone.
- Debug reports: the database table and its security rules are written and tested (only your allow-listed email can send; nobody can read through the app).

### Added in M1 (tested in the cloud)
- Sign-in screen: "Continue with Google" and "email me a code". Staying signed in after closing the app. Sign out.
- Consent screen in plain words (what the assistant sees, where it goes, what is stored). It cannot be skipped; your "I agree" is saved with the date and the version of the text.
- Settings: export my data (a file with everything stored about you), delete my account (deletes everything on the server and on the phone), privacy policy and terms.
- Database: tables for profiles, devices, consents, tasks, AI calls, remote settings and app versions. Each person can only reach their own rows. What you typed is only stored if you switch on "Help improve" — the database itself enforces that.
- Remote settings: the app downloads its settings (limits, kill switch, feature flags, …) at start and every 15 minutes, keeps a saved copy for offline use, and ignores bad values.

## What does not work yet / not tested
- Nothing has run on a real phone yet.
- Phone builds (EAS) not started: no `EXPO_TOKEN`. Command to run once it exists:
  `npx eas-cli init` (app and `sandbox-target-app/`), then
  `npx eas-cli build --platform android --profile preview --non-interactive` (in the repo root and in `sandbox-target-app/`).
- Debug reports not tested end-to-end: no Supabase project yet.
- The practice app's EAS build is untested (it's a plain Android project; EAS documents React Native projects — fallback in DECISIONS.md).
- No AI is connected yet (that's M3); the demo uses a scripted fake AI.
- M1 server parts are not deployed: no Supabase project/token yet. Real Google and email sign-in can't be tried until then (HUMAN-TODO 9–11).
- Privacy policy and terms are drafts; they need your review (QUESTIONS 2–4). There is no website copy yet.

## What you need to do
See `docs/HUMAN-TODO.md`: items 1 (Expo token), 3 (Supabase), 4 (paste the setup script — ready now), 5–6 and 9–11 (after Supabase: email codes, Google sign-in, deploy), 12 (read the legal drafts). Then phone checkpoint 1: `docs/qa/PHONE-CHECKLIST.md`.

## Test results (M1 round 2)
| Check | Result |
|---|---|
| `npx tsc --noEmit` | pass |
| `npm run lint` | pass (0 warnings) |
| `npm test` (Jest) | 122/122 pass (90 unit, 32 harness) |
| `npm run test:web` (Playwright, web build + fake backend) | 16/16 pass |
| `npm run test:db` | debug_reports 7/7, M1 core 48/48 checks pass |
| `npm run check:functions` (deno check) | pass |
| Kotlin JVM tests + module compile | pass (19/19) |
| Full app `assembleDebug` (new native deps expo-web-browser, expo-crypto) | pass (arm64, 3m06s) |

## M1 plan (round 1, developer)
Requirement IDs: ONB-1, ONB-3, PRIV-1, PRIV-2, PRIV-3 + M1 backend.
1. Migration `supabase/migrations/20261217000000_m1_core.sql` (7 tables, RLS, profile trigger, command-text opt-in trigger, `export_my_data`) + `supabase/tests/m1_core_rls.sql`.
2. Edge Functions `supabase/functions/remote-config`, `delete-account` (handler + Deno entry) + Jest tests.
3. App: `src/backend/*` (auth, Google, consent, device, account, gate, provider), `src/config/remoteConfig*`, screens `sign-in`, `consent`, `settings`, `delete-account`, `legal/[doc]`.
4. Legal drafts `docs/legal/*` + `scripts/build-legal.js`.
5. Playwright with a fake backend (`e2e/web/`), unit tests, `data-model.drawio`, docs.

## M0 plan (round 1, developer)
Requirement IDs: AGT-9 (decide where the loop lives) plus M0 groundwork for AGT-1, AGT-3, AGT-4, AGT-5 (native see/tap primitives, foreground service, STOP pill, compact screen JSON). Full AGT work is M4.
1. `scripts/cloud-setup.sh` — Android SDK for Gradle compiles.
2. Expo app (`app.config.ts`, `src/brand.ts`, `src/app/*`), local module `modules/seedha-agent` (Kotlin: accessibility service, foreground service, STOP pill, screen recorder, native dummy loop) + config plugin.
3. `sandbox-target-app/` — plain Kotlin practice app (contacts, chat, videos, checkout, login).
4. `tests/harness/` — screen fixtures, transitions, Node runner + minimal agent loop (`src/agent/`) with `ScriptedProvider` (`src/ai/`).
5. Hidden Debug screen (`src/app/debug.tsx`), `supabase/migrations/*_debug_reports.sql` + RLS tests.
6. `eas.json`, both app configs, `docs/qa/PHONE-CHECKLIST.md`.

## Done
- Setup (16 Dec 2026): tools checked; `eas-cli` 28.4.1 and `supabase` CLI 3.6.0 installed; tracking docs, `.gitignore` and `.env.example` created.

- M0 round 1 (16 Dec 2026): everything in the plan above, except the EAS builds and live debug-report upload (need owner accounts).

- M0 round 2 (16 Dec 2026): fixed the reviewer's two must-fix items and seven suggestions (see below).

## Round 2 fixes in plain words
- The hidden Debug screen can no longer slip into a public release by accident: if a build doesn't say which kind it is, it is treated as a public release (Debug off).
- Text on another app's screen can no longer pretend to be the end of the "untrusted" box and sneak instructions to the AI.
- STOP now cuts through waits and cancels a pending AI request, so it stops within about a second.
- AI errors are sorted into clear categories (bad key, rate limit, network, unknown).
- The notification has a proper small white icon, can't get stuck after a task ends, and release builds don't keep recent screens in memory.
- Small tidy-ups: setup-script instructions now agree with HUMAN-TODO; removed an unused, wrongly named sandbox name.

- M0 review PASS (16 Dec 2026, round 2). Ready to merge.

- M1 round 1 (17 Dec 2026): everything in the M1 plan above, plus carry-forward items 1 and 6.

- M1 round 2 (17 Dec 2026), in plain words:
  - Google sign-in is now safer: the link that comes back to the phone only carries a one-time code that is useless to anyone else, instead of the login keys themselves.
  - The app refreshes your login when you come back to it, so you are not logged out by surprise.
  - Switching off "Help improve" now also deletes commands already saved (as the privacy policy promises).
  - Deleting your account also clears the test data the Android part keeps; the data export now shows your email and how you sign in.

## In progress
- Phone checkpoint 1 — waiting for `EXPO_TOKEN` (then AGT-9 decision).
- M1 round 2 review.

## Carried forward (reviewer suggestions from M0 round 2, non-blocking)
1. ~~`StopSignal.request()` should be synchronised~~ — done in M1.
2. Strip control characters from `cls`/`id` in screen text before M4.
3. Narrow "every TypeError = network error" in M3.
4. Windows-friendly npm scripts (`cross-env`) — later, optional.
5. Make the harness "STOP during AI call" test really wait for cancellation.
6. ~~Fix the comment on `AgentForegroundService.running`~~ — done in M1.
7. (from M1 review, SHOULD-5) In M5, merge the remote `blocked_apps` / `payment_apps` lists with a built-in minimum that the server cannot remove (like the clamped limits).

## Blocked / waiting
- No `EXPO_TOKEN` yet → can't build phone APKs (needed at end of M0).
- No `GEMINI_API_KEY` yet → live AI tests skipped until then.
- No `SUPABASE_ACCESS_TOKEN` / project → debug reports and all M1 tables/functions tested locally only; not deployed.
- No Google OAuth client → "Continue with Google" tested only up to the redirect (fake backend).

## Note on branches
CLAUDE.md asks for one branch per milestone (`m<N>-<slug>`). This cloud session may only push to `claude/compassionate-cori-r3wwlb`, so M0 work goes there. M1 work is on a local `m1-accounts` branch created from M0's HEAD; the orchestrator decides where it is pushed.

## Notion
M0 synced 2026-12-16: "Seedha — Engineering wiki" (architecture pages, Milestones and Decisions databases, diagrams). M1 sync after M1 PASS.
