# Status

**In plain words:** Milestones 0, 1, 2 and 3 have passed review. M0 (the app skeleton, the Android "eyes and hands", the practice app and the test setup) is merged into `main`. M1 (sign-in with Google or email, the consent screen, export/delete my data, privacy policy and terms, and the server database) is merged into `main` via PR #2. The server is live (database + two server functions on the Mumbai project) and both phone apps are built (links below). Nothing has run on a real phone yet: phone checkpoint 1 is waiting on you. M2 (permission setup screens, sample commands, text and display settings) passed review in round 2 and is merged into `main` via PR #4 (1111f4d). M3 (AI connection) passed review in round 2 and is merged into `main` via PR #5 (7cfd87b): you can choose an AI (Gemini, OpenAI or Claude with your own key), test it, and let it do the practice task. "Continue with ChatGPT" is built but stays switched off until it is tried with a ChatGPT Plus account on your phone.

| | |
|---|---|
| Current milestone | M4 — Agent core: round 1 in progress on `m4-agent-core` |
| M0 | **PASS** (`docs/review/M0-round2.md`), merged to `main` via PR #1. Phone checkpoint 1 not yet run |
| M1 | **PASS** (`docs/review/M1-round2.md`), merged to `main` |
| Branch | `m2-permissions` merged via PR #4 (1111f4d). `m3-ai` merged via PR #5 (7cfd87b). M4 on `m4-agent-core`. |
| M2 | Round 1: CHANGES_REQUESTED (`docs/review/M2-round1.md`); round 2: **PASS** (`docs/review/M2-round2.md`). **M2 as a whole needs a new APK**: some commits are tagged `[ota]`, but their JS uses the new native permission functions, so it only works together with the new native build |
| M3 | Round 1: CHANGES_REQUESTED (`docs/review/M3-round1.md`); round 2: **PASS** (`docs/review/M3-round2.md`). **Needs a new APK** (expo-secure-store + sign-in listener are native) |
| Next | Phone checkpoint 1 (owner); M4 — agent core (phone checkpoint 2 at its end) |

## M3 — AI connection (round 1)
**Plan (requirements → files):**
- AI-6 one interface: `src/ai/types.ts` (+ provider "raw" turn data for replay), shared tool/message conversion `src/ai/convert.ts`, typed provider errors `src/ai/errors.ts`, HTTP + SSE helpers `src/ai/http.ts`, `src/ai/sse.ts`.
- Providers: `src/ai/gemini.ts`, `src/ai/openai.ts` (Responses API, also used by the ChatGPT plan), `src/ai/anthropic.ts`, `src/ai/chatgpt.ts`; factory `src/ai/registry.ts`.
- AI-2 keys: `src/ai/secrets.ts` (expo-secure-store, chunked; memory-only on web), wiped on account deletion; masked in UI.
- AI-3 test connection + plain messages: `src/ai/connection.ts`.
- AI-4 model picker: remote config `default_models` + new `model_options`, `src/ai/settings.ts`; migration `supabase/migrations/20261218000000_m3_ai_defaults.sql`.
- AI-1 screens: `src/app/ai.tsx` (choose provider, key, model, test), `src/app/ai-help/[provider].tsx` (how to get a key: steps + official links).
- AI-5 ChatGPT plan: PKCE + loopback (`src/ai/siwc/*`), native loopback listener `modules/seedha-agent/.../loopback/*` (new native code), behind `siwc_enabled` (off).
- Carried forward 3: only real network failures count as `AI_NETWORK` (`src/ai/errors.ts`, `src/agent/loop.ts`).

**Round 2 (review fixes), in plain words:**
- MUST-1 fixed: the normal test run (`npm test`) no longer talks to the real AI, so a busy or rate-limited Gemini cannot turn it red. Real-AI tests now run only on request: `npm run test:live` (it uses the shipped default model; another one with `GEMINI_LIVE_MODEL=gemini-3.5-flash npm run test:live`). If Gemini is busy or out of quota, that check is reported as INCONCLUSIVE instead of failed; a wrong-key or broken-answer result still fails. Details: `docs/architecture/testing.md`.
- Your answers (relayed by the session watcher) are in: the Gemini default is now **gemini-3.5-flash-lite** (flash stays in the list); Continue with ChatGPT stays off until checked against OpenAI's docs; Practice with your AI only in test builds. Live run: with the old default `gemini-3.5-flash`, 2 of 3 checks were INCONCLUSIVE ("rate limit"); with the new default `gemini-3.5-flash-lite`, 3/3 real passes in 8 s.
- Practice with your AI now refuses a tap on anything that is not on the current screen, and is shown only in test (development/preview) builds, as you decided (QUESTIONS 8).
- The ChatGPT sign-in listener can no longer be held up by another app opening idle connections; it also rebinds cleanly right after a previous attempt.
- Extra key-safety test for ChatGPT tokens (including a refresh); error replies are cleaned of any key or token we sent.
- "No internet" detection is narrower (a programming error that merely mentions "tls" or "timeout" is not called a network problem).
- New database test: the new "no credit" category is accepted, unknown ones are refused, and there is exactly one rule on that column.
- Agent-loop diagram shows the M3 provider layer.

**Test results (M3 round 2):**
| Check | Result |
|---|---|
| `npx tsc --noEmit` | pass |
| `npm run lint` | pass (0 warnings) |
| `npm test` (with `GEMINI_API_KEY` set, as in every session) | exit 0 — 257 pass (224 unit, 33 harness) |
| `npm run test:live` (opt-in) | new default `gemini-3.5-flash-lite`: 3/3 real passes (7.7 s), none inconclusive; earlier run with `gemini-3.5-flash`: 3 passed, 2 INCONCLUSIVE (rate limit) |
| `npm run test:web` | 50/50 pass (1 new: practice button shown in the development build) |
| Kotlin JVM tests | pass (40/40: LoopbackServerTest now 5) |
| `npm run test:db` | pass (debug_reports 7, M1 core, new M3 checks) |

**Round 1 — in plain words, what works now (cloud-tested):**
- **Settings → AI connection**: choose Google Gemini, OpenAI or Anthropic Claude. Each has **How to get a key** with simple numbered steps and buttons to the providers' own websites.
- **Keys are safe**: the key box hides what you type; once saved you only see dots and the last 4 characters. Keys are kept only on the phone in encrypted storage, never in logs, never sent to our server (a test checks this), and deleted with your account.
- **Model**: a recommended model is pre-selected (set from the server, so it can change without an app update); you can pick another or type a model name.
- **Test connection** says in plain words what happened: connected (and how fast), key not accepted, no credit / billing not set up, too many requests / free daily limit, no internet, model not available, or provider having problems.
- **Practice with your AI** (home): the practice task (open the practice app → Mom → type "I'll be late", never Send) done by your real AI. It can only use the practice app and can never press Send or Pay. Real Gemini did it on the pretend phone in 5 steps.
- **Continue with ChatGPT**: the full sign-in (secure browser page from OpenAI, a tiny listener inside the app that catches the answer, token refresh, sign-out) is built and tested with fakes, but **switched off** (`siwc_enabled`) because OpenAI's official pages could not be opened from here and the details are educated guesses (QUESTIONS 6). It needs your ChatGPT Plus account on the phone to prove it (checklist section N).
- Fixed from the carried-forward list: item 3 — only real internet problems are reported as "no internet"; other errors are not mislabelled.

**Not yet / not tested:**
- Nothing of M3 has run on a real phone. It needs a **new APK** (new native parts: encrypted storage and the sign-in listener). Phone steps: `docs/qa/PHONE-CHECKLIST.md` section "M3".
- OpenAI and Claude were tested with fake answers only (no OpenAI key here; Claude's API is blocked in this sandbox). The OpenAI default model name is not verified (QUESTIONS 7).
- Typing a command and pressing Start does not do tasks in other apps yet — that is M4 (agent core) and M5 (safety).
- Hosted server not changed: the new defaults are in `supabase/migrations/20261218000000_m3_ai_defaults.sql` (tested locally) and must be applied at the next deploy.
- Notion sync for M3: in progress after the PASS.

**Test results (M3 round 1):**
| Check | Result |
|---|---|
| `npx tsc --noEmit` | pass |
| `npm run lint` | pass (0 warnings) |
| `npm test` (Jest) | 245 pass (212 unit, 33 harness); 3 live Gemini tests skipped without a key |
| Live Gemini (round 1, then part of `npm test`; opt-in since round 2) | `gemini-3.5-flash-lite`: 3/3 pass. Default `gemini-3.5-flash`: test connection ✓ and wrong-key ✓ every run; the practice task passed in a full run (5 steps, never touched Send) but failed in 3 later runs because Gemini answered "model is experiencing high demand" (503) or took over 90 s — a provider-side problem, not ours. One automatic retry for "busy" answers was added. |
| `npm run test:web` (Playwright) | 49/49 pass (38 earlier + 11 M3) |
| Kotlin module compile + JVM tests | pass (38/38: 27 earlier + 11 M3 loopback) |
| `npm run test:db` (migrations incl. M3 + RLS) | pass (7 + all M1 checks) |
| Full app `:app:assembleDebug` (with expo-secure-store + loopback listener) | pass |


## Next session
- Check the ChatGPT sign-in (AI-5) against OpenAI's official docs (developers.openai.com/siwc/token-sharing-open-source and /sign-in) — in this session the site served a bot-check page. Waits on HUMAN-TODO 15; do not use a headless browser to get past the check (watcher decision). Alternatives: the owner pastes the doc sections, or a phone test with a ChatGPT Plus account.
- Apply the M3 migration (`20261218000000_m3_ai_defaults.sql`) to the hosted project at the next deploy.

## Phone checkpoint 1
Preview builds (open on the phone, install both):
- App: https://expo.dev/accounts/balrajdhawan/projects/phone-agent/builds/5d4d5687-d7d5-4d6b-a9b4-c92609d61eeb
- Practice app: https://expo.dev/accounts/balrajdhawan/projects/phone-agent-sandbox/builds/31a49a5c-b8e7-4484-bb7d-dcf48242ca7d

Then follow `docs/qa/PHONE-CHECKLIST.md` and send a debug report. Afterwards: read `public.debug_reports`, grade each step, fix issues, record the AGT-9 decision in DECISIONS.md.

## Handoff (steps 1–3 done; kept for reference)
Done: backend deployed (see DECISIONS "Hosted backend deployed through the Management API" — `db push` cannot reach port 5432 from the sandbox), debug allow-list entry added, EAS projects linked, env vars set, both preview builds started.

The next session has 5 environment variables: `EXPO_TOKEN`, `GEMINI_API_KEY`, `SUPABASE_ACCESS_TOKEN`, `SUPABASE_PROJECT_REF` (= `segbxlrmspfinytjqdrw`, Mumbai, free plan) and `SUPABASE_DB_PASSWORD`. Allowed domains include `*.supabase.co`, `*.pooler.supabase.com`, `api.supabase.com`, `generativelanguage.googleapis.com`, `api.notion.com`, `expo.dev`, `*.expo.dev`, `dl.google.com`. Work from `main` (M0 and M1 are merged). Run `npm ci` first; the environment setup script already installs the Android SDK.

**Owner-side state (2026-12-17):**
- Done: Expo, Gemini, Supabase project + tokens + DB password, setup script, Google OAuth client + Supabase Google provider, email provider (Confirm email on, OTP length 6), redirect allow-list `phoneagent://auth-callback`, `http://localhost:8081`.
- **Still pending (owner):** Gmail custom SMTP sender, then add `Your sign-in code: {{ .Token }}` to the **Magic Link** and **Confirm signup** templates. Until then the hosted project emails links only (the app handles links on the same phone). Don't block on this — phone checkpoint 1 can use Google sign-in.
- **Site URL: decided** — stays `http://localhost:3000` (owner reverted it 2026-12-17); switch it to the landing page's `https://` address in M9. Never set it to the app scheme. No action for the next session.

**If a command reports a blocked site**, add it to HUMAN-TODO 11 and continue with the EAS steps.

1. **Deploy the backend**
   ```
   npx supabase link --project-ref "$SUPABASE_PROJECT_REF"          # reads SUPABASE_DB_PASSWORD from the env if it needs the DB password
   npx supabase db push                                             # applies supabase/migrations/* (4 files)
   npx supabase functions deploy remote-config --no-verify-jwt --use-api
   npx supabase functions deploy delete-account --use-api
   ```
   Check: `curl -s https://segbxlrmspfinytjqdrw.supabase.co/functions/v1/remote-config -H "apikey: <anon key>"` returns `{"version":…,"config":{…}}`. Get the anon/publishable key with `npx supabase projects api-keys --project-ref "$SUPABASE_PROJECT_REF"`.
   Also set the redirect URLs (HUMAN-TODO 9) if the owner hasn't — do NOT change the Site URL to the app scheme (see HUMAN-TODO 9; it stays until there is an https landing page). Redirect URLs: `phoneagent://auth-callback` and `http://localhost:8081/**` (Dashboard → Authentication → URL Configuration, or the Management API `PATCH /v1/projects/{ref}/config/auth` with `uri_allow_list` only).

2. **Put the owner's email on the debug allow-list** (do NOT commit it anywhere; it is read from `src/brand.ts`):
   ```
   EMAIL=$(sed -n "s/.*contactEmail: '\([^']*\)'.*/\1/p" src/brand.ts)
   curl -sS -X POST "https://api.supabase.com/v1/projects/$SUPABASE_PROJECT_REF/database/query" \
     -H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN" -H "Content-Type: application/json" \
     --data "{\"query\":\"insert into private.debug_reporters (email) values ('$EMAIL') on conflict do nothing\"}"
   ```
   (Fallback: ask the owner to run that `insert` in the Supabase SQL editor.)

3. **EAS projects and preview builds**
   - App: `npx eas-cli init --non-interactive`. Because the config is `app.config.ts`, EAS prints the project id instead of writing it: put it in the `EAS_PROJECT_ID` constant in `app.config.ts`. Commit (`[native]`).
   - EAS environment variables for builds (public values, not secrets; `eas.json` maps profile → environment):
     `npx eas-cli env:set preview --name EXPO_PUBLIC_SUPABASE_URL --value https://segbxlrmspfinytjqdrw.supabase.co --visibility plaintext --non-interactive`
     `npx eas-cli env:set preview --name EXPO_PUBLIC_SUPABASE_ANON_KEY --value <anon key> --visibility plaintext --non-interactive`
     (same two for `development` if a dev build is wanted).
   - Sandbox: `cd sandbox-target-app && npx eas-cli init --non-interactive` (writes `app.json`). Commit.
   - Build both: `npx eas-cli build --platform android --profile preview --non-interactive --no-wait` in the repo root and in `sandbox-target-app/`. Free plan, low-priority queue: expect 15–60 min. If EAS rejects the plain-Android sandbox project, use the fallback in DECISIONS.md ("Sandbox practice app is plain Android").

4. **Phone checkpoint 1:** give the owner both build links (expo.dev build pages) and point to `docs/qa/PHONE-CHECKLIST.md` (now includes Google and email sign-in). After the owner sends a debug report, read `public.debug_reports` (service role / dashboard), grade each step, fix issues, and record the AGT-9 decision in DECISIONS.md.

5. **Continue Loop A with M2** (ONB-2, ONB-4, PRIV-4) on branch `m2-permissions`, while waiting for the phone result.

### Branch notes
- Per-milestone branches `m<N>-<slug>` are allowed now (e.g. `m2-permissions`). One milestone per branch; the owner merges to `main`.
- Commit tags `[native]` / `[ota]` and the session trailers as before.

### Carried forward (non-blocking reviewer suggestions)
1. ~~Synchronise `StopSignal.request()`~~ — done (M1).
2. Strip control characters from `cls`/`id` in screen text — before M4.
3. ~~Narrow "every TypeError = network error"~~ — done (M3).
4. Windows-friendly npm scripts (`cross-env`) — optional, before M9.
5. Make the harness "STOP during AI call" test really wait for cancellation.
6. ~~Fix the comment on `AgentForegroundService.running`~~ — done (M1).
7. M5: merge remote `blocked_apps` / `payment_apps` with a built-in minimum the server cannot remove (M1 review SHOULD-5).
8. ONB-1: real Google and email sign-in on the phone are unproven until checkpoint 1 (Hermes crypto, PKCE deep link, email link back to the app).
9. Auth callback: drop failed entries from the per-code exchange cache so retrying a link gets a fresh attempt (M1 round 3 SHOULD-2).
10. M2: comment on `PermissionLogic.STORE_INSTALLERS` that it only picks ✗ vs ? and can never give ✓ (M2 round 2 SHOULD-1).
11. M2: the Android permission probes have no automated test; report PHONE-CHECKLIST P1 (restricted-settings card never ✓ on a fresh install) at the next phone checkpoint (M2 round 2 SHOULD-2).
12. QUESTIONS 5 (voice-first off by default) was answered by the session watcher on the owner's behalf — owner to confirm before voice ships in M6.
13. M3: `scrubSecrets` also blanks harmless header values (e.g. `application/json`); scrub only credential headers (M3 round 2 SHOULD-1).
14. M3: `test:live` uses POSIX env syntax (Windows) — fold into item 4 (`cross-env`) (M3 round 2 SHOULD-2).
15. M3: note the 16-connection loopback limit in `docs/architecture/native-module.md` (M3 round 2 SHOULD-3).
16. QUESTIONS 6–8 (ChatGPT off, Gemini flash-lite default, practice in test builds only) were answered by the session watcher on the owner's behalf — owner to confirm personally.
17. The M3 migration was edited in place because it is not on the hosted DB yet; any later change needs a new migration file.

## M2 — Permission setup (rounds 1–2)
**Round 2 (review fixes):**
- MUST-1 fixed: "Allow restricted settings" can no longer show a false ✓ on Android 15+. It shows ✓ only when you really allowed it; a downloaded (not store) install shows ✗; unsure shows "?". Phone checklist step 17 now checks this.
- The "Accessibility must be on" check can no longer be skipped by a code wrapper that forgets it (it is now required).
- Tutorial wording: "no messages are sent, and nothing is deleted or bought".
- Normal look now has readable contrast everywhere (buttons, links, red "Not yet"), tested.
- Battery ✓ on Xiaomi/Oppo/Realme/Vivo/Samsung/OnePlus adds "Also check the extra steps below".
- QUESTIONS 5 answered: voice-first home stays off by default; it is now offered as a switch on the sample-commands step of first-run setup, and in Settings.
- **M2 as a whole needs a new APK** (new native code); nothing here can ship over the air alone.

**Plan (requirements → files):**
- ONB-2 guided permission setup: native state probe (`modules/seedha-agent/.../permissions/`), checklist logic + wording + phone-maker tips (`src/permissions/`), screen `src/app/permissions.tsx`, first-run step in the route gate, link in Settings; "no task without Accessibility" enforced in `src/agent/loop.ts`.
- ONB-4 first-task tutorial: `src/onboarding/samples.ts`, `src/app/tutorial.tsx`.
- PRIV-4 app accessibility settings: `src/ui/theme.ts`, `src/ui/AppearanceProvider.tsx`, `src/app/display.tsx`, voice-first home in `src/app/index.tsx`.

**In plain words — what works now (cloud-tested):**
- After sign-in and consent, a new user sees **Set up your phone**: five steps (Allow restricted settings, Screen access, Microphone, Notifications, Battery), each with ✓ or ✗ read from the phone itself, plain instructions, and a button that opens the right Android screen. Coming back from Android Settings re-checks everything automatically.
- Battery tips for Xiaomi/Redmi/POCO, Oppo/Realme, Vivo/iQOO, Samsung and OnePlus (picked from the phone's maker), with a button that tries to open the maker's own Autostart/battery screen.
- **No task can start until Screen access is on** — the agent itself refuses (not just the button), and home shows a red banner with a link back to setup.
- Then **Try one of these first**: three safe sample commands (meditation video on YouTube, alarm 6:30 am, what's in my email). Picking one puts it in the home screen's command box.
- **Text and display** in Settings: large text, high contrast, voice-first home (big mic button first). Saved on the phone.
- Phone setup, sample commands and display settings are all reachable later from Settings.

**Not yet / not tested:**
- Nothing of M2 has run on a real phone. It needs a **new APK** (new native code: permission checks, two new Android permissions). The M2 phone steps are in `docs/qa/PHONE-CHECKLIST.md` (section "M2 screens"), for the next build.
- Restricted-settings detection on Android 15 and the phone-maker screens are best-effort until tested on real phones.
- The command box and mic don't run tasks yet: the AI is connected in M3/M4, voice in M6.
- Notion synced for M2 (architecture pages, diagrams incl. onboarding-flow, Milestones and Decisions databases).

**Test results (M2 round 2):**
| Check | Result |
|---|---|
| `npx tsc --noEmit` | pass |
| `npm run lint` | pass (0 warnings) |
| `npm test` (Jest) | 166/166 pass (133 unit, 33 harness) |
| `npm run test:web` (Playwright, fake backend) | 38/38 pass (18 earlier + 20 M2) |
| Kotlin module compile + JVM tests | pass (27/27: 19 earlier + 8 M2) |
| Full app `:app:assembleDebug` (manifest has `RECORD_AUDIO` + `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`) | pass (round 2) |

## What works now (tested in the cloud)
- **M0:** app skeleton; Android part (read screen as compact list, tap, type, scroll, back/home, open apps, STOP pill, task notification, password guard, last-20-screens recorder); practice app; pretend-phone harness; AGT-9 background test in both loop modes; hidden Debug screen and debug reports.
- **M1:**
  - Sign in with Google or by email (6-digit code, or the link in the email while the hosted email templates can't show codes). Secure PKCE sign-in; stays signed in after restart; login refreshed when the app comes back.
  - Consent screen in plain words; cannot be skipped; saved with date and version.
  - Settings: export my data, delete my account (server + phone), privacy policy and terms (drafts with your edits: Mumbai server, Google data, Indian law/Bengaluru courts, contact email).
  - Server database with "only your own rows" rules on every table; command text only with opt-in and deleted on opt-out; remote settings fetched at start and every 15 minutes.

## What does not work yet / not tested
- Nothing has run on a real phone yet (checkpoint 1 builds above). Server is deployed and answers (`remote-config` returns the config; `delete-account` refuses calls without a login).
- Emails contain a link, not a code, until custom SMTP + template edit (HUMAN-TODO 9). The link must be opened on the same phone.
- No AI connected yet (M3); the demo uses a scripted fake AI.
- Legal texts stay DRAFT until a lawyer review before public release.

## Test results (M1 round 3)
| Check | Result |
|---|---|
| `npx tsc --noEmit` | pass |
| `npm run lint` | pass (0 warnings) |
| `npm test` (Jest) | 124/124 pass (92 unit, 32 harness) |
| `npm run test:web` (Playwright, fake backend) | 18/18 pass |
| `npm run test:db` | debug_reports 7/7, M1 core 50/50 |
| `npm run check:functions` (deno check) | pass |
| Kotlin module compile + JVM tests | pass (19/19) |

## History
- Setup (16 Dec): tools, tracking docs.
- M0 rounds 1–2 (16 Dec): built; PASS in round 2; merged via PR #1.
- M1 round 1 (17 Dec): accounts, consent, privacy screens, backend, Edge Functions, remote config.
- M1 round 2 (17 Dec): Google sign-in moved to PKCE; token refresh on resume; opt-out deletes command text; account deletion clears native data; export shows email + sign-in method. PASS.
- M1 round 3 (17 Dec): owner edits to legal drafts and contact email; emailed sign-in links work (`/auth-callback`); export shows Google name/picture; AGT-9 native test always stops its foreground service; phone checklist covers sign-in; HUMAN-TODO and this handoff updated.

- After M1 merge: hosted backend deployed, EAS projects linked, first preview builds of both apps started; M2 started.
- M2 round 1: phone setup checklist with real permission state (ONB-2), sample commands (ONB-4), text and display settings (PRIV-4); agent loop refuses to start without Accessibility.
- M2 round 2: review fixes (no false ✓ for restricted settings on Android 15+, required readiness check, AA contrast, wording, battery note); voice-first offered during setup, off by default (QUESTIONS 5). **PASS.**
- M3 round 1 (18 Dec): AI providers (Gemini, OpenAI, Claude, ChatGPT plan behind a switch), keys in encrypted storage, test connection, model picker, practice with your AI. CHANGES_REQUESTED (live test made `npm test` red).
- M3 round 2 (18 Dec): live AI tests opt-in (`npm run test:live`) with inconclusive handling; practice fail-closed + dev/preview only; loopback hardening; token-safety test; narrower network pattern; AI_QUOTA SQL test; diagram. **PASS.**

## Notion
M0 and M1 synced; M2 synced after M2 PASS round 2. M3 sync in progress after M3 PASS round 2.
M0 synced 2026-12-16: "Seedha — Engineering wiki" (architecture pages, Milestones and Decisions databases, diagrams). M1 synced 2026-12-17 (after M1 PASS round 3). M2 synced after M2 PASS round 2 (merged via PR #4).
