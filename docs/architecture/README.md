# Seedha — how the code works (living docs)

This folder explains the codebase. Pages written so far: overview, tech-stack, folder-map, app, native-module, agent, ai-providers, backend, testing (M0–M4), safety (M5); M6 (voice & chat) is described in app, native-module, agent and safety (no separate voice page); analytics (M7, + the M9 "What we collect" switch); release (M8, with the owner's runbook in `../RELEASE.md`); open-source (M9: licence, PR checks, signing fingerprint, secrets). Claude Code keeps it up to date at the end of every milestone, and the Reviewer checks that it matches the code. A readable copy is mirrored to Notion.

| Page | What it covers |
|---|---|
| `overview.md` | The big picture in plain words: what runs on the phone, in the cloud, and how they talk. Links to the diagrams. |
| `tech-stack.md` | Every library/service, its version, why it was chosen, and what it costs. |
| `folder-map.md` | Every top-level folder and important file: what it does, in one line each. |
| `app.md` | The Expo app: screens, navigation, state, remote config, updates. |
| `native-module.md` | The Kotlin part: accessibility service, background service, STOP pill, safety guards, what JS can call. |
| `agent.md` | The agent loop, tools/quick actions, prompts and their versions, screen compaction, limits. |
| `ai-providers.md` | How each AI provider is connected (ChatGPT plan, Gemini, OpenAI, Claude), token counting. |
| `safety.md` | How SAFE-1…6 are enforced, layer by layer. |
| `analytics.md` | Usage counting (USE-1/2), the analytics rows and their queue (ANL-1), the owner's admin views (ANL-2), crash reports and the scrubber (ANL-3). |
| `backend.md` | Supabase: tables, row-level security, edge functions, what data is stored and what is never stored. |
| `testing.md` | Cloud tests, pretend-phone harness, phone checklist, laptop-later tests; how to run each. |
| `release.md` | Builds, over-the-air updates (channels, critical updates, never mid-task), versions, the native fingerprint, the "Update needed" gate, signing. Owner's step-by-step: `../RELEASE.md`. |
| `open-source.md` | Licence and trademark, community files, the automatic checks on every pull request (CI, CodeQL, Dependabot, DCO, secret scan), official builds from tags and the About-screen fingerprint, self-hosting (M9). Owner's settings checklist: `../GITHUB-SECURITY.md`. |

Decisions with reasons live in `../DECISIONS.md`. Requirement-to-code mapping lives in `../TRACEABILITY.md`.

## Diagrams (`../diagrams/`)

Diagrams are draw.io files. Open them at app.diagrams.net (File → Open from → GitHub works directly with the repo) or with the draw.io extension in VS Code.

| File | Shows |
|---|---|
| `architecture.drawio` | Phone app, native part, other apps, AI providers, Supabase, Expo EAS, GitHub — and what talks to what. |
| `agent-loop.drawio` | One command from start to finish, including every safety check. |
| `data-model.drawio` | Database tables and links (M1; M7: `setup_events`, `tasks.prompt_version`, the owner-only `admin` views). |
| `onboarding-flow.drawio` | Setup screens and permission steps (M2): sign-in → consent → phone setup checklist → sample commands → home, and where tasks are blocked. |
| `chatgpt-sign-in.drawio` | "Continue with ChatGPT" (M3): PKCE, the 127.0.0.1 listener, token exchange, refresh, sign-out. |
| `release-flow.drawio` | Code → PR checks (M9) → review → native fingerprint check → new APK (tag → release-verify, M9) or over-the-air update → phones; critical updates and the update gate (M8). |

Each `.drawio` file has a `.png` export next to it for quick viewing on GitHub and in Notion. Export in a cloud session: `docker run --rm -v <dir>:/data mirror.gcr.io/rlespinasse/drawio-export --format png --scale 1.5` (the `mirror.gcr.io` copy avoids Docker Hub rate limits).
