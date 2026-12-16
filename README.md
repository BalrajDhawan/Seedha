# Seedha
Seedha || A Phone Agent

## How to use this starter kit

This folder is the starting point of your app's code folder. Claude Code reads these files and builds the app.

## What's inside

| File | What it is |
|---|---|
| `docs/PRD.md` | The requirements (the product manager's document). Everything is checked against this. |
| `CLAUDE.md` | House rules Claude Code reads automatically every time (tech choices, safety rules). |
| `.claude/agents/developer.md` | The **Developer** — builds the app in 9 steps (M0–M8). |
| `.claude/agents/reviewer.md` | The **Reviewer** — checks the code against the requirements, says PASS or "fix these". |
| `.claude/agents/qa.md` | **QA** — writes test cases, tests on an Android emulator, reports bugs. |
| `prompts/00-kickoff.md` | The one prompt you paste into Claude Code. It runs the Developer → Reviewer loop, then the QA → Developer → Reviewer loop, until everything passes. |

## Steps

Everything is built in **Claude Code on the web** — no laptop setup. Follow `docs/CLOUD-SETUP.md`:

1. Put these files in a private GitHub repo named `seedha`.
2. Create a cloud environment at claude.ai/code (allowed sites + keys listed in CLOUD-SETUP).
3. Start a session on the repo, pick Opus, paste `prompts/00-kickoff.md`.
4. At 4 checkpoints it gives you a download link: install the test app on your Android phone, follow `docs/qa/PHONE-CHECKLIST.md`, send a debug report from inside the app.
5. Check `docs/STATUS.md` (progress, plain English) and `docs/HUMAN-TODO.md` (what it needs from you) — from the Claude app on your phone if you like.

Your laptop is only needed later, if at all (see `docs/qa/LAPTOP-LATER.md` once it exists).

## Things to do yourself this week (no code needed)

- Get a free Gemini API key at Google AI Studio (for testing).
- Create a free GitHub account if you don't have one.
- Create a free Supabase account and a free Expo account.
- Decide India-first vs US-first, and the licence (Apache-2.0 is the default — see PRD §14).
- Before making the GitHub repo public, follow `docs/GITHUB-SECURITY.md` (about 20 minutes of clicking).
- Check the name you like on the Play Store and for a domain.

## Architecture diagram

Ask Claude Code: "Read docs/PRD.md section 10 and draw the architecture as a draw.io file at docs/architecture.drawio." It can write the draw.io file directly; open it at app.diagrams.net.
