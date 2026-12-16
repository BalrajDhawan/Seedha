# Status

**In plain words:** Milestone 0 passed review (round 2) and is ready to merge. The last M0 step — the test on your phone — waits for your Expo token. Meanwhile work moves on to Milestone 1 (accounts & backend). The app, its Android "eyes and hands" part, and the practice app all compile here in the cloud, and all cloud tests pass. What we still don't know — and only your phone can tell us — is whether it really sees and taps on a real phone, and whether it keeps working when you leave the app (the AGT-9 test). For that we need an Expo account to build the phone app (HUMAN-TODO item 1).

| | |
|---|---|
| Current milestone | M0 — Foundations + proof of the hard part |
| Review round | M0: PASS in round 2 (`docs/review/M0-round2.md`) · phone checkpoint 1 pending |
| Working branch | `claude/compassionate-cori-r3wwlb` |
| Blocked on owner | Expo token (to build APKs), Supabase project (to receive debug reports) — see `docs/HUMAN-TODO.md` |

## What works now (tested in the cloud)
- The app skeleton (home, settings, hidden Debug screen) — also runs in a web browser for tests.
- The Android part: reads another app's screen as a short list of elements, taps, types, scrolls, goes back/home, opens apps; shows a floating STOP pill and a "task running" notification; never types into password fields; keeps the last 20 screens for debug reports. It compiles, and the full app builds into an APK here.
- The practice ("Sandbox") app with contacts, a chat with a Send button, videos, a fake "Pay now" checkout and a login screen. It builds into an APK here.
- The "pretend phone": recorded screens of the practice app, YouTube, WhatsApp, Gmail and Settings. The real agent loop taps through them with a scripted fake AI — all scenarios pass.
- The background test (AGT-9) in both versions (JavaScript loop and native loop), ready to run on your phone.
- Debug reports: the database table and its security rules are written and tested (only your allow-listed email can send; nobody can read through the app).

## What does not work yet / not tested
- Nothing has run on a real phone yet.
- Phone builds (EAS) not started: no `EXPO_TOKEN`. Command to run once it exists:
  `npx eas-cli init` (app and `sandbox-target-app/`), then
  `npx eas-cli build --platform android --profile preview --non-interactive` (in the repo root and in `sandbox-target-app/`).
- Debug reports not tested end-to-end: no Supabase project yet.
- The practice app's EAS build is untested (it's a plain Android project; EAS documents React Native projects — fallback in DECISIONS.md).
- No AI is connected yet (that's M3); the demo uses a scripted fake AI.

## What you need to do
See `docs/HUMAN-TODO.md`: items 1 (Expo token), 3 (Supabase), 4 (paste the setup script — ready now), 5–6 (after Supabase). Then phone checkpoint 1: `docs/qa/PHONE-CHECKLIST.md`.

## Test results (M0 round 2)
| Check | Result |
|---|---|
| `npx tsc --noEmit` | pass |
| `npm run lint` | pass (0 warnings) |
| `npm test` (Jest) | 82/82 pass (50 unit, 32 harness) |
| `npm run test:web` (Playwright, web build) | 3/3 pass |
| Kotlin JVM tests | 19/19 pass |
| Gradle: native module compile, full app `assembleDebug`, sandbox `assembleDebug` | pass |
| `scripts/test-db.sh` (migration + RLS) | 7/7 checks pass |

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

## In progress
- Phone checkpoint 1 — waiting for `EXPO_TOKEN` (then AGT-9 decision).
- M1 — Accounts & backend (next).

## Carried forward (reviewer suggestions from M0 round 2, non-blocking)
1. `StopSignal.request()` should be synchronised (rare race with `clear()`).
2. Strip control characters from `cls`/`id` in screen text before M4.
3. Narrow "every TypeError = network error" in M3.
4. Windows-friendly npm scripts (`cross-env`) — later, optional.
5. Make the harness "STOP during AI call" test really wait for cancellation.
6. Fix the comment on `AgentForegroundService.running`.

## Blocked / waiting
- No `EXPO_TOKEN` yet → can't build phone APKs (needed at end of M0).
- No `GEMINI_API_KEY` yet → live AI tests skipped until then.
- No `SUPABASE_ACCESS_TOKEN` / project → debug reports tested on local Supabase only.

## Note on branches
CLAUDE.md asks for one branch per milestone (`m<N>-<slug>`). This cloud session may only push to `claude/compassionate-cori-r3wwlb`, so M0 work goes there. The owner merges it to `main`; later milestones can use `m<N>-…` branches once the owner allows it.

## Notion
M0 sync: in progress (see end of milestone note).
