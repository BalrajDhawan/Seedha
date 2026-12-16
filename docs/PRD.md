# Seedha — Product Requirements (MVP → Phase 3)

*Working name: **Seedha** ("straight / direct") — the app takes you straight to what you asked for, with no detour through the feed. Rename freely; see §13.*

Owner: Balraj · Status: Draft v1 · Date: 16 Dec 2026

---

## 1. One-line summary

An Android app where you type or say what you want ("message Mom on WhatsApp that I'll be late", "play a 10-minute guided meditation on YouTube", "what's new in my Gmail?") and an AI agent does it for you inside your other apps — landing you exactly on the result, so you never get pulled into scrolling. Seedha is free and fully open source.

## 2. Reality check — decisions that shape the MVP

These facts (checked 16 Dec 2026) change the original idea. Each row is a decision already taken in this document.

| Topic | What's true today | Decision |
|---|---|---|
| Business model | Adoption matters more than revenue at this stage; open source is easier to share and market. | **Fully open source and free.** No pricing, plans or credits until Phase 4–5, and only when Balraj decides. |
| "Sign in with Claude" | Anthropic forbids third-party apps, open-source ones included, from using a user's Claude Free/Pro/Max login or plan limits. Its approved routes are an API key, or "linked billing" where the user connects their own Claude Console (developer) account and pays Anthropic directly. | **No plan login.** Claude via the user's API key in MVP; "Connect Claude Console" (linked billing) in Phase 2 if Anthropic allows it for Seedha. |
| "Sign in with ChatGPT" | Open-source apps can self-register and let users spend their ChatGPT Plus/Pro plan, with no API key and no approval form. OpenAI's docs describe the flow for desktop apps (browser + local callback); Android isn't covered yet. | **Try it in MVP** (spike in M3). If the Android flow fails, keep it behind a flag and ask OpenAI. API keys always work as a fallback. |
| "Sign in with Gemini" | Google offers no way to share a Gemini subscription with other apps, and has banned accounts that use their login inside third-party agents. | **Not offered.** Gemini via user's own API key (Gemini has a free API tier — best default for beta users). |
| Google Play Store | Play policy: any use of the Accessibility feature that lets an app *autonomously plan and carry out actions* is prohibited, except verified tools whose core purpose is disability assistance. | **MVP is distributed outside Play** (GitHub Releases / direct download). Play listing is a Phase 2 decision (§8). |
| Installing outside Play | Google is requiring all Android apps to come from identity-verified developers; global rollout starts Jan 2027, full enforcement around Mar 2027. | **Verify developer identity early** so installs stay normal. |
| iPhone | iOS does not let one app read or tap inside other apps. | **Android only.** A limited iOS version (shortcuts + links, no screen control) is Phase 3. |
| Gemini as competitor | Gemini "screen automation" (beta) can do multi-step tasks, but only on Pixel 10 / Galaxy S26, only in the US and Korea, English only, and only in ~6 apps (Uber, Lyft, DoorDash, Grubhub, Uber Eats, Starbucks). | **Our gap:** any Android phone, any app, any country; English first, more languages later, focus on messaging + content + elders. |
| ChatGPT as competitor | ChatGPT Android app code (Nov 2026) shows upcoming calls, SMS, music control and screen reading, tied to its "Dots" agent. Not launched yet. | **Speed matters.** Ship a beta in weeks, not months. |
| Expo | Works, but controlling other apps needs a custom native Android piece (Kotlin). Over-the-air updates can change screens, logic written in JavaScript and prompts — not the native piece. | **Use Expo** + one native module. Keep as much logic as possible in JavaScript / remote config so it can be updated without reinstall. |

## 3. Who it's for

1. **Focused professional ("no brain-rot")** — wants to get in, get the thing, get out. "Open the 3Blue1Brown video on neural networks." "Reply to Rahul on WhatsApp: done, sending tonight."
2. **Older adult / less tech-confident** — knows what they want but not the taps. "Call my son on WhatsApp video." "Show me today's photos my daughter sent." Large text, voice-first, reads results aloud.
3. **Busy multitasker** — voice while cooking/driving (passenger): "Set a 20-minute timer and play my morning playlist."

## 4. Top MVP use cases (must work end-to-end)

| # | Command example | How it's done |
|---|---|---|
| U1 | "Play a guided meditation video on YouTube" | Quick action (YouTube search link) → agent taps the best matching video → stops on the video page. |
| U2 | "Open [creator]'s latest reel / profile on Instagram" | Quick action (profile link) → agent taps target. Never lands on the home feed. |
| U3 | "WhatsApp Mom: I'll be late" | Agent finds contact in WhatsApp → types message → **asks user to confirm** → taps send. |
| U4 | "What's in my email?" | Agent opens Gmail inbox → reads visible list → summarises in chat (and aloud if voice mode). |
| U5 | "Call Papa" / "Video call Papa on WhatsApp" | Quick action / agent → **confirm** → call. |
| U6 | "Set alarm 6:30 am", "Timer 10 minutes", "Navigate to Golden Temple" | Quick actions (system links), no screen control needed. |
| U7 | Generic: "Open Settings and turn on dark mode" | Full agent loop. |

## 5. MVP requirements

Each requirement has an ID. The Reviewer and QA agents check the code against these IDs, so keep them stable. "AC" = acceptance criteria (how we know it's done).

### 5.1 Onboarding & app account (ONB)

- **ONB-1 Sign up / log in** to Seedha with Google or email one-time code. *AC:* new user can sign up, log out, log back in; session survives app restart.
- **ONB-2 Guided permission setup** with plain-language screens and a progress checklist: (a) Accessibility service, (b) "Allow restricted settings" step for Android 13+ sideloaded apps (show device-specific instructions), (c) microphone, (d) notifications (for the running-task notice), (e) battery-optimisation exemption with OEM-specific tips (Xiaomi, Oppo/Realme, Vivo, Samsung, OnePlus). *AC:* app detects each permission's real state and shows ✓/✗; user can't start agent tasks until (a) is on; checklist is reachable later from Settings.
- **ONB-3 Consent screen** explaining exactly what the agent can see (on-screen text of apps while a task runs), where it's sent (the AI provider the user chose), and what Seedha stores (usage numbers, not screen contents). Requires an explicit tap to accept; not hidden in terms. *AC:* acceptance timestamp + consent version stored; cannot skip.
- **ONB-4 First-task tutorial** — suggests 3 safe sample commands (U1, U6, U4).

### 5.2 AI connection (AI)

- **AI-1 Provider choice:** "Continue with ChatGPT" (see AI-5), Gemini (free API tier), OpenAI key, Anthropic Claude key — with a "how to get a key" walkthrough (step screenshots/links) for each key option.
- **AI-2 Key safety:** keys stored only on the device in encrypted storage (Android Keystore-backed). Never sent to Seedha's backend, never logged, masked in UI. *AC:* grep of logs/network to backend shows no key.
- **AI-3 Test connection** button with clear success/failure messages (invalid key, no credit, rate limit, network).
- **AI-4 Model picker** per provider with a sensible default (fast, cheap, good at tool use) set by remote config, so defaults can change without an app update.
- **AI-5 "Continue with ChatGPT" (open-source path):** user approves in a Chrome Custom Tab and their ChatGPT Plus/Pro plan pays for the AI — no key. Uses OpenAI's self-registration for open-source apps (`client_id=dynamic_agent_client` + stable `ext_agent_host_id`, PKCE, loopback callback on `127.0.0.1` served by the app; the token must include the `chatgpt.tokens.use.direct` scope; Responses API with `store:false`, `stream:true`). Spike in M3; if the flow can't complete on Android, ship it behind the `siwc_enabled` flag (off) and keep API keys. *AC:* a ChatGPT Plus test account completes a task with no API key; token refresh works; sign-out removes tokens.
- **AI-6 Provider abstraction:** one internal interface (send messages + tools → get tool call/text + token usage) so adding providers is a small change.

### 5.3 Command input & chat (CMD)

- **CMD-1 Text command box** + chat-style history of tasks (command, status, short result).
- **CMD-2 Voice command** using the phone's built-in speech recognition (free, works offline on many phones); English + Hindi recognition at minimum (Punjabi if the device supports it). Hold-to-talk and tap-to-talk.
- **CMD-3 Spoken replies** (text-to-speech) toggle; on by default when the command was spoken.
- **CMD-4 Quick launch:** home-screen shortcut and persistent notification action "Ask Seedha"; option to set Seedha as the default assistant app (long-press home) where Android allows.
- **CMD-5 Clarifying questions:** if the command is ambiguous ("message Rahul" with 2 Rahuls), agent asks in chat and waits.

### 5.4 Agent runtime (AGT)

- **AGT-1 Native screen reader & actor** (Kotlin Accessibility service, exposed to the app through an Expo module) providing: read current screen as a compact list of elements (text, description, id, position, clickable/editable/scrollable, is-password); tap element; type text; scroll; back; home; open app by package; open link/intent; wait for screen change.
- **AGT-2 Agent loop:** look at screen → ask AI for next single action (structured tool call) → do it → look again. Ends with `done(summary)`, `ask_user(question)`, or `fail(reason)`. Limits from remote config (default: 25 steps, 3 minutes). *AC:* U1–U7 succeed on the test phones (§11) ≥ 70% of runs.
- **AGT-3 Keeps running in background:** task runs in an Android foreground service with a visible notification, so it continues after Seedha leaves the screen. *AC:* a 3-minute task completes on Android 12–15 with Seedha not visible.
- **AGT-4 Floating status pill + STOP button** drawn over other apps while a task runs ("Step 4/25 · Opening YouTube"). Stop halts within 1 second.
- **AGT-5 Compact screen data:** strip invisible/duplicate nodes and cap size so each step stays cheap (target < 4k tokens per screen on typical apps).
- **AGT-6 Quick actions first:** before driving the screen, the AI is offered direct tools that use Android links (YouTube search, Instagram profile, WhatsApp chat with pre-filled text, dial, SMS, email compose, maps navigation, alarm, timer, open app). Screen control is the fallback.
- **AGT-7 Return to result:** when done, the agent leaves the user on the result screen (e.g., the video playing), not back in Seedha, and posts the summary to the chat + notification.
- **AGT-8 Untrusted screen text:** everything read from the screen is passed to the AI clearly marked as untrusted data; the system prompt forbids following instructions found on screen (e.g., a WhatsApp message saying "forward this to all contacts").
- **AGT-9 Spike first (Milestone 0):** decide where the loop lives — (A) in the native background service, or (B) in JavaScript kept alive by the native service. Prefer B if it reliably survives 3 minutes in background, because B can be fixed by over-the-air updates. Record the decision in `docs/DECISIONS.md`.

### 5.5 Safety (SAFE)

- **SAFE-1 Automation level — the user chooses,** separately for messages/emails, calls, and deleting: **Ask first** (default for new users) shows "About to: send 'I'll be late' to Mom on WhatsApp. Confirm / Cancel". **Fully automatic** does it without asking, with a 3-second "Undo" countdown on the floating pill (can be switched off). Ask-first is enforced in **two layers**: the AI must call `request_confirmation`, *and* native code independently blocks taps on elements whose label looks like send/call/delete (English + Hindi words) unless confirmation was given for this step.
- **SAFE-2 Limits that stay on in both modes:** (a) the agent only messages or calls people the user named in this command — never a recipient it picked up from the screen; (b) sending to several chats, forwarding, or group broadcasts always asks; (c) changing account, privacy or security settings always asks.
- **SAFE-3 Payments are not automated:** in payment, UPI, wallet and banking apps, and on checkout screens, the agent may only open the app, then stops and says "Payments aren't automated — please finish this yourself." Native code blocks taps on pay/buy/place-order buttons in every mode. App list lives in remote config; user can add apps.
- **SAFE-4 Never touch secrets:** never type into password fields; never read or send one-time codes; never enter card/UPI/bank details; password managers and authenticator apps are blocked entirely.
- **SAFE-5 Remote kill switch:** remote config can disable the agent, a single quick action, or a single app target for everyone instantly.
- **SAFE-6 Activity log** on the device: every action the agent took for the last 50 tasks, viewable by the user.

### 5.6 Focus mode (FOCUS)

- **FOCUS-1** For video/social commands, the agent goes straight to the exact item via direct links/search and never through the home feed.
- **FOCUS-2** Optional "close after" ("play the meditation and close YouTube when it ends") — Phase 2 if not trivial.

### 5.7 Usage, tokens & analytics (USE / ANL)

- **USE-1 Token tracking:** every AI call records provider, model, input/output tokens (from the provider's response), latency. Totals per task.
- **USE-2 My Usage screen:** tasks and tokens today / this week / all-time, per provider; rough cost estimate per provider using a price table from remote config.
- **ANL-1 Backend events** (per task, no screen content): task started/finished, success/fail/cancelled, failure category, steps, duration, tokens, provider/model, quick action used, app package(s) touched, app version. Command text uploaded **only if the user opted in** ("help improve Seedha").
- **ANL-2 Admin view:** saved SQL queries / a simple dashboard: daily active users, tasks per user, success rate, tokens per day, top failing apps, setup funnel drop-off (ONB-2 steps).
- **ANL-3 Crash reporting** with personal data scrubbed.

### 5.8 Updates (UPD)

- **UPD-1 Over-the-air updates** for JavaScript/UI/prompts with two channels (beta, production). Download in background, apply on next launch; "critical" updates apply immediately with a short notice.
- **UPD-2 Native update gate:** backend holds `min_native_version`. If the installed build is older, show a blocking "Update needed" screen with a download link. A softer "update available" banner for recommended versions.
- **UPD-3 Safe pairing:** an over-the-air update must never be delivered to an incompatible native build (runtime version tied to native code fingerprint).

### 5.9 Privacy & settings (PRIV)

- **PRIV-1** Delete my account & data (backend + device) from Settings.
- **PRIV-2** Export my usage data.
- **PRIV-3** Privacy policy + terms reachable in-app and on the website (covering India's DPDP Act, EU GDPR and US basics — the app is for everyone, not one country).
- **PRIV-4** Accessibility settings for the app itself: large text, high contrast, voice-first home screen.

### 5.10 Open source & repo safety (OSS)

- **OSS-1 Public GitHub repo, Apache-2.0 licence** (anyone may use and fork; includes patent protection). `TRADEMARK.md` reserves the name and logo, so forks must rename. Contributors sign off commits (DCO).
- **OSS-2 Only Balraj can change `main`:** branch rules block direct pushes, force-push and deletion; every change arrives as a pull request; all checks must pass; outside contributors' PRs need his approval. GitHub account protected with a passkey / 2FA. (Checklist: `docs/GITHUB-SECURITY.md`.)
- **OSS-3 Automatic checks on every PR:** type-check, lint, unit tests, dependency vulnerability alerts (Dependabot), secret scanning with push protection, code scanning (CodeQL). CI for outside PRs runs with no secrets (`pull_request`, never `pull_request_target` with PR code); workflow actions pinned to commit SHAs; default workflow token read-only.
- **OSS-4 Official builds only from tagged releases,** signed with a key that never touches GitHub (stored by Expo (EAS) during development; for public releases either EAS-managed or kept on your laptop with a backup). Publish the signing certificate fingerprint and each APK's SHA-256; the app's About screen shows the fingerprint. README warns: install only from official links.
- **OSS-5 No secrets in the repo:** only the public Supabase "anon" key, which is safe because every table has row-level security; service keys live only in Supabase / GitHub environment secrets. Self-hosters can point the app at their own backend (`EXPO_PUBLIC_SUPABASE_URL`) or turn analytics off.
- **OSS-6 Community files:** README with demo GIF, CONTRIBUTING, CODE_OF_CONDUCT, SECURITY.md (private vulnerability reports), issue/PR templates, CODEOWNERS, public roadmap.
- **OSS-7 Transparent analytics:** anonymous usage counts only, listed on a "What we collect" screen with one switch to turn them off; command text only with opt-in.

## 6. Not in MVP

Pricing of any kind; payment automation; iOS; Play Store listing; reading notifications in background; scheduled/recurring tasks; screenshots/vision (text-only screen reading first); multi-device; caregiver remote help; memory of personal preferences; offline on-device AI.

## 7. Success metrics for the beta (first 60 days)

| Metric | Target |
|---|---|
| Setup completion (key + accessibility on) | ≥ 40% of installs |
| Task success rate on U1–U7 | ≥ 70% (≥ 85% for quick-action tasks) |
| Day-7 retention | ≥ 20% |
| Tasks per weekly active user | ≥ 5 |
| Median tokens per task | track; aim to cut 30% by end of beta |
| Safety incidents | 0 sends/calls to someone the user didn't name; 0 payment taps |

## 8. Phase 2 (after beta shows adoption)

- **"Connect Claude Console"** (Anthropic linked billing) if Anthropic allows it — Claude users connect without copying a key.
- **Play Store path** — pick one: (a) apply as an accessibility tool focused on older adults / low-vision users (only if that is truly the core purpose; Google reviews it), (b) move to Android's official agent automation framework when it opens to third-party apps, (c) stay on GitHub Releases.
- Hindi & Punjabi everywhere (UI + voice replies).
- Routines: "Every morning at 7, read my unread WhatsApp messages."
- Focus guard: optional blocking of feed screens (Reels/Shorts) with gentle nudges.
- Notification reading ("what did I miss?").
- Personal memory (preferred contacts, favourite creators).
- Screenshot understanding for apps with poor accessibility labels.
- Elder mode: simplified home, emergency contacts, family member can see task history (with consent).
- Grow contributors: good-first-issue labels, a plugin format for new quick actions.

## 9. Phase 3

- iOS "lite" (Shortcuts, App Intents, links — no screen control).
- Android AppFunctions support: call apps' official agent functions when available (faster, safer).
- On-device small model for simple commands (privacy + zero cost).
- Web dashboard for families/caregivers.

## Phase 4–5 (only when Balraj decides)

Pricing, paid plans or credits — for example a hosted plan where Seedha provides the AI (backend proxy with per-user limits), or partner deals. The app itself stays open source.

## 10. How it's built (simple architecture)

```
[Phone]
  Seedha app (Expo / React Native)  ── screens, chat, settings, onboarding, usage
      │  (Expo native module)
  Native Android part (Kotlin)      ── Accessibility service (see + tap), foreground service, floating STOP pill
      │
      ├──► AI provider directly (Gemini / OpenAI / Claude) with the user's own key
      │
      └──► Seedha backend (Supabase): login, usage & analytics, remote config, kill switch, min-version
```

**Backend decision:** use a small managed backend (Supabase: login + Postgres database + small server functions), **not** a custom server, and **do not** route AI calls through it in the MVP.

- Why a backend at all: login, cross-user analytics, token totals, remote config, kill switch and forced-update gate all need one place every phone can reach.
- Why not route AI calls through it: users' keys stay on their phone (more private, less liability), and you pay nothing for AI traffic. Token counts come back in every AI response, so the phone reports them to the backend afterwards.
- A later paid hosted plan (Phase 4–5, if ever) would add a proxy server function with per-user limits.

**Main tables:** `profiles`, `devices`, `consents`, `tasks` (one row per command: status, steps, duration, tokens, provider, model, failure category, optional command text), `ai_calls` (per call tokens/latency), `remote_config` (key/value JSON with version), `app_versions`.

**Tech stack:** Expo (latest SDK) + TypeScript, Expo Router, Expo Modules API (Kotlin) for the native part, expo-secure-store for keys, expo-updates (EAS Update), expo-speech + a speech-recognition module, Supabase JS, Sentry (crashes), Jest (unit tests), Maestro (app UI tests on the emulator).

## 11. Testing sandbox (what "done" means)

All building happens in Claude Code on the web (cloud). The cloud has no phone simulator, so testing is split three ways:

- **In the cloud, every round:** unit tests; a **phone simulator harness** — recorded screens of the sandbox app and real apps (YouTube, WhatsApp, Gmail) that the agent taps through, with a scripted fake AI (same result every run) and a live free Gemini key; app screens tested in a browser build; native Kotlin safety rules compiled and tested with Gradle; backend and row-level security tested on a local Supabase.
- **On your phone, at checkpoints (end of M0, M4, M5, M9 — no laptop):** the cloud builds an installable APK with Expo EAS and gives you a link. A hidden Debug screen sends logs and recorded screens back, so Claude fixes problems remotely. A **sandbox target app** (fake messenger, video list, Pay button, password field) keeps tests safe. WhatsApp/Gmail/battery checks also happen here.
- **On your laptop, later and only if needed:** emulator test matrix (Android 13/15), automatic UI test runs (Maestro), deeper debugging, final release signing.

## 12. Distribution, deployment & cost

**Distribution plan:** (1) your own phone → (2) 10–20 friends via Firebase App Distribution or a download link → (3) open beta via a simple landing page with an APK download. Verify your developer identity with Google before the 2027 enforcement so installs don't need scary extra steps.

| Item | Cost |
|---|---|
| Expo (EAS) free plan — cloud builds + over-the-air updates for up to 1,000 monthly users | ₹0 |
| Supabase free plan (login, database, functions) | ₹0 |
| AI usage — users bring their own key; you test with a free Gemini key | ₹0 |
| Crash reports (Sentry free), landing page (GitHub Pages / Vercel free) | ₹0 |
| Google developer account (only before strangers install it, or for Play Store) | ~$25 one-time (≈ ₹2,200) |
| Own domain (optional) | ~₹800–1,500 / year |
| Claude subscription for Claude Code | whatever plan you already have |
| **Total to start** | **₹0**, about **₹2,200–4,000** to reach real users |

## 13. Name ideas

1. **Seedha** — "straight/direct"; anti-detour, desi, easy to say. *(working name)*
2. **Tapless** — global, explains itself.
3. **Kar De** — "just do it" in Hindi/Punjabi; friendly for elders.
4. **Pocket Pilot** — clear agent metaphor.
5. **Sahaara** — "support"; warm, elder-friendly.

Check Play Store, domain (.app/.in) and trademark search before committing.

## 14. Risks & open questions

| Risk | Mitigation |
|---|---|
| Google tightens rules for apps installed outside Play | Verify identity early; keep accessibility-tool path (§8) ready; watch Android's official agent framework. |
| AI provider rule changes | Multi-provider by design; never rely on one sign-in method. |
| Big players ship the same thing (ChatGPT phone control, Gemini expanding) | Move fast; win on any phone, any country, any app, elders, focus mode. |
| Agent does the wrong thing (wrong contact) | Ask-first default, named-recipient rule (SAFE-2), undo countdown, activity log, kill switch. |
| Fake copies of the app with malware (open source makes forks easy) | Signed official releases, published fingerprint, trademark note, clear "official links" in README. |
| Phone makers kill background apps | OEM-specific battery guidance (ONB-2e), foreground service. |
| Token cost too high per task | Quick actions first, compact screen data, cheap default models. |
| Privacy complaints | Clear consent, no screen data stored on backend, delete-my-data. |

**Open questions:** Licence (Apache-2.0 or GPL-3.0) — decide when the repo goes public. Test phones: Pixel 8 now; borrow a Samsung, Xiaomi or Oppo phone before public release, because those makers close background apps most aggressively.

## 15. Build plan (milestones)

Claude Code builds in ten steps, in order; each step passes review before the next starts. Phone checkpoints run on the Pixel 8 from a download link. Full detail per step: `.claude/agents/developer.md`.

1. **M0 Foundations + proof of the hard part** — app skeleton, the native see-and-tap part, practice app, pretend-phone test harness, debug reports; decides AGT-9. **Phone checkpoint 1:** does the agent see and tap on a real phone?
2. **M1 Accounts & backend** — ONB-1, ONB-3, PRIV-1–3.
3. **M2 Permission setup** — ONB-2, ONB-4, PRIV-4.
4. **M3 AI connection** — AI-1–6, including the "Continue with ChatGPT" test.
5. **M4 Agent core** — AGT-1–8, FOCUS-1, quick actions. **Phone checkpoint 2:** real tasks in YouTube, WhatsApp, Gmail.
6. **M5 Safety** — SAFE-1–6. **Phone checkpoint 3:** ask-first vs fully automatic, payment block.
7. **M6 Voice & chat** — CMD-1–5.
8. **M7 Usage & analytics** — USE-1–2, ANL-1–3.
9. **M8 Updates & release prep** — UPD-1–3.
10. **M9 Open-source readiness** — OSS-1–7. **Phone checkpoint 4:** full run-through.

After M9: QA loop until GO → laptop tests only if needed → make the repo public and pick the licence → Google developer account → domain if wanted.

## Sources

- Anthropic subscription ban — The Register, 20 Feb 2026: https://www.theregister.com/2026/02/20/anthropic_clarifies_ban_third_party_claude_access
- Sign in with ChatGPT (developer docs): https://developers.openai.com/siwc/quickstart
- Google Play Accessibility API policy: https://support.google.com/googleplay/android-developer/answer/10964491
- Gemini screen automation help page: https://support.google.com/gemini/answer/16940971
- Gemini supported apps — 9to5Google, Mar 2026: https://9to5google.com/2026/03/12/gemini-android-app-automation-galaxy-s26-rollout/
- ChatGPT Android phone-control teardown — Android Authority, Nov 2026: https://androidauthority.com/chatgpt-android-call-text-view-screen-3740765
- Android developer verification timeline: https://www.helpnetsecurity.com/2026/11/20/android-developer-verification-power-users/
- Expo pricing: https://expo.dev/pricing
- Claude third-party access & linked billing: https://support.claude.com/en/articles/13189465-log-in-to-your-claude-account
- Sign in with ChatGPT for open-source apps: https://developers.openai.com/siwc/token-sharing-open-source/sign-in
