# Overview

**In short:** The app runs on your Android phone. A small native part (Kotlin) can see the screen of other apps and tap or type in them, using Android's Accessibility feature. The app's "brain" (TypeScript) looks at the screen, asks an AI what to do next, and asks the native part to do it, one step at a time. A free Supabase backend holds accounts, consent records, usage numbers and remote settings (M1). No AI traffic and no screen contents go through the backend.

**AI (M3):** the user picks an AI in Settings → AI connection: Gemini, OpenAI or Claude with their own key (kept only in the phone's encrypted storage), or their ChatGPT plan via "Continue with ChatGPT" (built, switched off until proven on a phone). The phone calls the AI directly. See `ai-providers.md`.

**Doing tasks (M4):** type a command and press Start. The agent tries a quick action first (YouTube search, Instagram profile, WhatsApp/SMS/email draft, dialer, maps, alarm, timer — these only open or pre-fill), otherwise it reads the screen, asks your AI for one step, does it and repeats. It follows your choice for messages, calls and deleting (ask on the floating pill first, or do it with a 3-second Undo — M5), always asks for people you didn't name, forwarding and privacy settings, never presses Pay, never touches passwords or codes, never goes through a video/social feed, and leaves you on the result with a summary in the chat and a notification; every action goes into an activity log on the phone. See `agent.md` and `safety.md`.

**Voice & chat (M6):** the home screen is a chat. Tap or hold the mic to speak (the phone's own speech recognition, English / Hindi, Punjabi where the phone has it); replies are read aloud when you spoke (never codes or money). If a command is unclear the assistant asks one question in the chat and continues with your answer. Quick launch: long-press the app icon, a home-screen shortcut, an optional "Ask" notification, or long-press home if you pick the app as digital assistant. See `app.md`.

**Open source (M9):** the code is Apache-2.0 and every pull request is checked automatically on GitHub without secrets (tests, secret scan, CodeQL, sign-off); only the owner can change `main`. Official APKs come only from release tags; Settings → About shows the signing fingerprint and how to check a download. Settings → What we collect lists exactly what usage numbers and crash reports contain, with one switch to turn both off. See `open-source.md` and `analytics.md`.

Diagrams: [`../diagrams/architecture.drawio`](../diagrams/architecture.drawio) ([png](../diagrams/architecture.png)), [`../diagrams/agent-loop.drawio`](../diagrams/agent-loop.drawio) ([png](../diagrams/agent-loop.png)), [`../diagrams/onboarding-flow.drawio`](../diagrams/onboarding-flow.drawio) ([png](../diagrams/onboarding-flow.png)) — first-run setup (M2), [`../diagrams/chatgpt-sign-in.drawio`](../diagrams/chatgpt-sign-in.drawio) ([png](../diagrams/chatgpt-sign-in.png)) — Continue with ChatGPT (M3).

**First run (M2):** sign in → consent → phone setup checklist (real ✓/✗ for each permission, re-checked when you come back from Android Settings) → three safe sample commands → home. Tasks cannot start until Accessibility is on; the agent loop itself checks this.

## What runs where

| Place | What | Updatable over the air? |
|---|---|---|
| Phone — app (JS) | Screens, agent loop + quick actions + M4 safety checks + versioned prompt, AI providers + AI connection screens (M3), safety settings, activity log and the JS safety layer (M5), chat, voice settings, clarifying questions, what may be read aloud (M6), debug screen | Yes (M8: `expo-updates`, channels beta / production, only to APKs with the same native fingerprint, never mid-task — `release.md`) |
| Phone — native module (Kotlin) | Accessibility service (read screen, tap, type, scroll, back, home, open app, open link/intent with IntentGuard — M4), Confirm/Cancel on the pill and result notification (M4), permission state probe + setup screen openers (M2), foreground service + notification, STOP pill, screen recorder, the native safety guard on every tap / typing / screen read (M5), 127.0.0.1 sign-in listener (M3), speech recognition + text-to-speech + shortcuts / Ask notification / assist entry (M6) | No — needs a new APK |
| Phone — Sandbox practice app | Fake contacts / chat / videos / checkout / login, for safe testing | No (separate APK) |
| Supabase | Accounts (Google / email code), consents, devices, tasks, AI calls, remote config, app versions, debug reports; Edge Functions `remote-config`, `delete-account` | Migrations / function deploys |
| Expo EAS | Builds installable APKs from GitHub code; EAS Update serves over-the-air updates (M8) | — |
| Cloud test sandbox | Phone simulator harness, Kotlin JVM tests, Playwright on the web build, Postgres RLS tests | — |

## One step of a task (M0)

1. JS asks the native module for the screen → gets compact JSON (see `native-module.md`).
2. JS wraps it as untrusted data and asks the AI provider (M0: a scripted fake) for ONE tool call.
3. JS checks STOP, then calls the matching native primitive (tap / type / …).
4. Repeat until `done`, `ask_user`, `fail`, STOP, the step limit (25) or the time limit (3 min).

## Status of the big open question (AGT-9)

Where should the loop live? M0 builds both options so the owner's phone decides:
- **Option B (preferred):** the loop runs in JavaScript; the native foreground service keeps the process alive; waits use a native timer because JS timers may pause in the background.
- **Option A (fallback):** the loop runs inside the native service.

The Debug screen runs a 3-minute dummy task in each mode and reports which survived. Decision goes into `../DECISIONS.md`.
