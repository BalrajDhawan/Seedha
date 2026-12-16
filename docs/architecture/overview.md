# Overview

**In short:** The app runs on your Android phone. A small native part (Kotlin) can see the screen of other apps and tap or type in them, using Android's Accessibility feature. The app's "brain" (TypeScript) looks at the screen, asks an AI what to do next, and asks the native part to do it, one step at a time. A free Supabase backend holds accounts, consent records, usage numbers and remote settings (M1). No AI traffic and no screen contents go through the backend.

**AI (M3):** the user picks an AI in Settings → AI connection: Gemini, OpenAI or Claude with their own key (kept only in the phone's encrypted storage), or their ChatGPT plan via "Continue with ChatGPT" (built, switched off until proven on a phone). The phone calls the AI directly. See `ai-providers.md`.

Diagrams: [`../diagrams/architecture.drawio`](../diagrams/architecture.drawio) ([png](../diagrams/architecture.png)), [`../diagrams/agent-loop.drawio`](../diagrams/agent-loop.drawio) ([png](../diagrams/agent-loop.png)), [`../diagrams/onboarding-flow.drawio`](../diagrams/onboarding-flow.drawio) ([png](../diagrams/onboarding-flow.png)) — first-run setup (M2), [`../diagrams/chatgpt-sign-in.drawio`](../diagrams/chatgpt-sign-in.drawio) ([png](../diagrams/chatgpt-sign-in.png)) — Continue with ChatGPT (M3).

**First run (M2):** sign in → consent → phone setup checklist (real ✓/✗ for each permission, re-checked when you come back from Android Settings) → three safe sample commands → home. Tasks cannot start until Accessibility is on; the agent loop itself checks this.

## What runs where

| Place | What | Updatable over the air? |
|---|---|---|
| Phone — app (JS) | Screens, agent loop, AI providers + AI connection screens (M3), safety rules in JS (M5), debug screen | Yes (from M8, `expo-updates`) |
| Phone — native module (Kotlin) | Accessibility service (read screen, tap, type, scroll, back, home, open app), permission state probe + setup screen openers (M2), foreground service + notification, STOP pill, screen recorder, native guards, 127.0.0.1 sign-in listener (M3) | No — needs a new APK |
| Phone — Sandbox practice app | Fake contacts / chat / videos / checkout / login, for safe testing | No (separate APK) |
| Supabase | Accounts (Google / email code), consents, devices, tasks, AI calls, remote config, app versions, debug reports; Edge Functions `remote-config`, `delete-account` | Migrations / function deploys |
| Expo EAS | Builds installable APKs from GitHub code | — |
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
