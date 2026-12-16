# CLAUDE.md — Seedha (AI phone agent for Android)

You are working on **Seedha**, a free, fully open-source (Apache-2.0, public GitHub repo) Android app (Expo / React Native + a native Kotlin module) where users type or speak a command and an AI agent completes it inside their other apps via the Android Accessibility service.

## Source of truth

1. `docs/PRD.md` — product requirements. Every requirement has a stable ID (ONB-1, AGT-4, SAFE-1 …). **Never invent scope; never silently drop scope.** If a requirement is impossible or unclear, write it in `docs/QUESTIONS.md` and continue with the rest.
2. `docs/DECISIONS.md` — architecture decisions (append-only log: date, decision, why, alternatives).
3. `docs/STATUS.md` — current milestone, loop round, what's done, what's blocked. Update it at the end of every work session.
4. `docs/TRACEABILITY.md` — table: requirement ID → files implementing it → tests covering it → status. Developer keeps it current; Reviewer and QA verify it.

## Documentation (required, every milestone)

- **The repo is the source of truth:** `docs/architecture/*.md` (index in `docs/architecture/README.md`) and draw.io diagrams in `docs/diagrams/*.drawio`. Docs change in the same branch as the code they describe.
- Write for the owner: plain English first, then technical detail. Each page starts with a 3–5 line summary.
- **Diagrams:** draw.io XML files (escape `&`, `<`, `"` in labels). Update `architecture.drawio` and `agent-loop.drawio` whenever the design changes; add the new diagrams listed in the architecture README at their milestones. Export a `.png` next to each `.drawio` (e.g., with a headless draw.io Docker image); if export isn't possible, note it in HUMAN-TODO and continue.
- **Notion mirror:** at the end of each milestone, if the Notion connector is available in the session, update the Notion page "Seedha — Engineering wiki": one sub-page per architecture page (same titles), a "Milestones" database (milestone, status, date, review rounds, phone checkpoint result), a "Decisions" database (from DECISIONS.md), and the diagram PNGs. Never put keys or personal data in Notion. If Notion isn't reachable, write "Notion sync pending for M<N>" in STATUS.md.

## The team (subagents in `.claude/agents/`)

- `developer` — writes code and tests for one milestone at a time.
- `reviewer` — reads code against the PRD, writes `docs/review/…`, verdict PASS or CHANGES_REQUESTED. Never edits app code.
- `qa` — writes test cases, runs them in the cloud sandbox (pretend-phone harness, browser build) and via the phone checklist, writes `docs/qa/…` with bugs. Never edits app code (may edit test code and the sandbox target app).

The orchestration loop is described in `prompts/00-kickoff.md`.

## Where you are running (important)

You run in **Claude Code on the web** (a cloud VM: Node 22, OpenJDK 21 + Gradle, Docker, PostgreSQL 16, Chrome; 4 vCPU / 16 GB). Setup is described in `docs/CLOUD-SETUP.md`.

- **No Android emulator and no USB phone here.** Never plan work that needs `adb` or an emulator during the cloud phase.
- **Compile** the native Kotlin module and sandbox app with Gradle after installing Android command-line tools (`scripts/cloud-setup.sh`, needs `dl.google.com`). Run Kotlin unit tests (JVM / Robolectric) here.
- **Installable APKs** come from Expo EAS cloud builds (`eas build --platform android --profile preview --non-interactive`, uses `EXPO_TOKEN`). Free plan: ~30 builds/month, low-priority queue — build only at phone checkpoints or when a native change must be verified.
- **Backend tests:** run Supabase locally with Docker (`supabase start`) for migrations and RLS tests; deploy to the real project only with `SUPABASE_ACCESS_TOKEN` at checkpoints.
- **Live AI tests:** Gemini (`GEMINI_API_KEY`) and OpenAI work from here. Anthropic API calls with a Console key are blocked inside cloud sessions — test the Anthropic provider with mocks only.
- **Phone feedback loop:** dev builds include a hidden Debug screen that uploads logs and recorded screen trees to the Supabase `debug_reports` table (dev builds and the owner's account only, never in release builds). Read those reports to debug phone problems remotely.
- If a domain is blocked, stop that step, add the domain to `docs/HUMAN-TODO.md` ("add to cloud environment allowed domains"), and continue with other work.
- Push work to branches `m<N>-<slug>` on GitHub; the owner merges. Keep sessions productive: when blocked on the owner, move to the next unblocked item.

## Fixed technical decisions (change only via DECISIONS.md with reasons)

- **Platform:** Android only (minSdk 28, target latest). No iOS work in MVP.
- **Name is a working name.** "Seedha" may change (e.g., to "Kar De"). Keep the display name, icon and store text in ONE config place (`app.config.ts` + `src/brand.ts`). Use a neutral Android application ID that doesn't contain the name: `dev.balraj.phoneagent` (and `dev.balraj.phoneagent.sandbox` for the practice app). Don't hard-code the name in strings, code identifiers or prompts.
- **App:** Expo (latest stable SDK), TypeScript strict, Expo Router, development builds (not Expo Go).
- **Native:** one local Expo module `modules/seedha-agent` (Kotlin) via the Expo Modules API, with a config plugin that adds the AccessibilityService, its XML config, the foreground service, and required manifest entries. Accessibility overlay for the STOP pill uses `TYPE_ACCESSIBILITY_OVERLAY` (no SYSTEM_ALERT_WINDOW).
- **Agent loop location:** decided in Milestone 0 spike (PRD AGT-9). Default preference: loop in JS kept alive by the native foreground service (so it is updatable over the air); fall back to native Kotlin if JS is not reliable for 3 minutes in background.
- **AI providers:** called **directly from the device**. ChatGPT plan via "Continue with ChatGPT" (OpenAI open-source self-registration flow, AI-5), or the user's own key for Gemini, OpenAI (Responses API), Anthropic (Messages API). One `AIProvider` interface: `(messages, tools, model) → {toolCall | text, usage: {inputTokens, outputTokens}, latencyMs}`. A `ScriptedProvider` for tests.
- **Keys:** `expo-secure-store` only. Never in logs, analytics, crash reports, backend, or AsyncStorage.
- **Backend:** Supabase (Auth with Google + email OTP, Postgres with Row Level Security on every table, Edge Functions for `remote-config` and `delete-account`). SQL migrations live in `supabase/migrations/`. No AI traffic through the backend in MVP.
- **Remote config:** fetched at launch + every 15 min, cached; contains default models, step/time limits, blocked apps, kill switches, feature flags (e.g., `siwc_enabled`), price table, `min_native_version`, `recommended_native_version`, system prompt version.
- **Updates:** `expo-updates` with channels `beta` and `production`; `runtimeVersion` policy `fingerprint`.
- **Crash reporting:** Sentry with PII scrubbing (strip screen text, commands, keys).
- **Tests (cloud phase):** Jest (unit); **phone simulator harness** (`tests/harness/`: recorded screen-tree fixtures + transition maps that the agent loop taps through in Node, with `ScriptedProvider` and live Gemini); UI tests on the Expo **web** build with Playwright (native module mocked); Kotlin JVM tests; SQL/RLS tests on local Supabase. **Phone phase:** `docs/qa/PHONE-CHECKLIST.md` on the owner's phone. **Laptop phase (later):** Maestro + emulators.

## Non-negotiable rules

- Safety rules SAFE-1…SAFE-6 are enforced in **native code as well as prompts**. A prompt alone is never enough. Payment buttons (SAFE-3) and secrets (SAFE-4) are blocked in every mode; the named-recipient rule (SAFE-2) applies even in Fully automatic mode.
- Screen text sent to the AI is wrapped as untrusted data (AGT-8).
- **The repo is public.** No secrets committed, ever — not even in tests or examples. `.env*` and keystores in `.gitignore`. Provide `.env.example`. Only `EXPO_PUBLIC_*` values (Supabase URL + anon key) may ship in the app. Write code and comments as if strangers will read them.
- No pricing, payments, paywalls or credit systems anywhere in the code (pricing is Phase 4–5).
- When you need something only the human can do (create Supabase/Expo/Google accounts, paste keys, test on a real phone), write it in `docs/HUMAN-TODO.md` with exact steps, and keep working on everything else.
- Each change notes whether it touches **native code** (needs a new APK) or **JS only** (can ship over the air). Put this in the commit message: `[native]` or `[ota]`.
- Small commits, conventional messages, one milestone per branch `m<N>-<slug>`.
- Plain-English summaries for the human in STATUS.md — the owner prefers simple language without jargon.
