# Seedha — say what you want, your phone does it

*"Seedha" (straight / direct) is a working name and may change. The name lives in one place, `src/brand.ts`.*

A free, open-source Android app: you **type or say** what you want — "WhatsApp Mom: I'll be late", "play a
10-minute guided meditation on YouTube", "what's new in my email?" — and an AI assistant does it **inside your
other apps**, taking you straight to the result without a detour through the feed.

<!-- Demo GIF: to be recorded on a real phone (docs/HUMAN-TODO.md item 23). Save it as docs/media/demo.gif and
     replace this comment with: ![Demo: a spoken command opens a WhatsApp chat and waits for Confirm](docs/media/demo.gif) -->
> **Demo video coming soon.** The app is in a private test on real phones.

## How it works, in plain words

1. You give a command (typing or voice).
2. The app reads what is on the screen of the app it is working in — only while **your** task runs — using
   Android's Accessibility feature, and asks the AI you chose what to do next.
3. It taps, types and scrolls for you, and stops at the result. A **STOP** button is always on screen.

The AI is **yours**: your own free Gemini key, an OpenAI or Claude key, or (being tested) your ChatGPT plan.
Your command and the screen text go **straight from your phone** to that AI provider — never through our server.

## Safety promises

These rules are checked twice — in the app's TypeScript and again in its Android (Kotlin) part — so a
confused AI or a trick message on screen cannot get around them:

- **You decide how much it may do alone.** "Ask first" (default) asks before every message, call or delete;
  "Fully automatic" has a 3-second Undo (on by default; it can be switched off).
- **Only the people you named.** It never messages or calls someone you didn't mention without asking you;
  forwarding and group messages always ask.
- **Payments are paused.** It never pays, buys or places an order, never opens payment, UPI, bank or wallet
  apps, and stops as soon as a screen shows money.
- **Never your secrets.** It never reads or types passwords or one-time codes and never opens password
  managers or authenticator apps.
- **Your data:** no screen contents are stored on our server, your AI key stays on your phone (encrypted), and
  you can export or delete everything from Settings.
- **What we collect** (Settings → What we collect): anonymous usage numbers and cleaned crash reports — listed
  exactly, with **one switch to turn them off**. The text of your commands is sent only if you opt in to
  "Help improve".

## Install — only from official links

> **Install the app only from the links below.** Open-source apps are easy to copy; a fake copy could steal your
> AI key or worse. Never install a copy someone sends you as a file.

- **Official releases:** https://github.com/BalrajDhawan/Seedha/releases (each release lists the APK's
  SHA-256 and the signing-certificate fingerprint).
- **Private test builds** (invited testers only): the project's Expo build pages,
  `https://expo.dev/accounts/balrajdhawan/projects/phone-agent/builds/…`, shared by the maintainer.

Before installing, check the file (Settings → **About** in the app explains it too):
`sha256sum <file>.apk` (Windows: `certutil -hashfile <file>.apk SHA256`) must equal the SHA-256 in the release
notes; developers can also run `apksigner verify --print-certs <file>.apk` and compare the certificate
fingerprint. If anything differs, do not install it. In the app, Settings → About shows which certificate your
copy is signed with and whether it is the official one.

Requirements: Android 9 or newer. The app is not on the Play Store (Google's rules don't allow
assistants that operate other apps there), so Android asks you to allow installing it.

## Run your own copy

Point the app at your own backend (a free Supabase project) with `EXPO_PUBLIC_SUPABASE_URL` and
`EXPO_PUBLIC_SUPABASE_ANON_KEY`, or build it without analytics (`EXPO_PUBLIC_ANALYTICS=off`). Step by step:
[`docs/SELF-HOSTING.md`](docs/SELF-HOSTING.md). If you publish it, please give it your own name and icon
([`TRADEMARK.md`](TRADEMARK.md)).

## Contribute

Bug reports, ideas and pull requests are welcome — see [`CONTRIBUTING.md`](CONTRIBUTING.md) (sign your commits
with `git commit -s`). Security problems: **privately**, see [`SECURITY.md`](SECURITY.md). Where it's heading:
[`ROADMAP.md`](ROADMAP.md). Everyone follows the [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md).

How the code works: [`docs/architecture/`](docs/architecture/README.md) (start with `overview.md`).
Requirements: [`docs/PRD.md`](docs/PRD.md). Decisions and why: [`docs/DECISIONS.md`](docs/DECISIONS.md).
Progress: [`docs/STATUS.md`](docs/STATUS.md).

### How this project is built

The code is written with Claude Code (an AI coding assistant) in a loop of Developer → Reviewer → QA, each
checking the work against the requirements; the maintainer reviews and merges every change. The house rules
the assistant follows are in [`CLAUDE.md`](CLAUDE.md), the loop in `prompts/` and `.claude/agents/`. Automatic
checks run on every pull request (`.github/workflows/`).

## Licence

Apache License 2.0 — see [`LICENSE`](LICENSE) and [`NOTICE`](NOTICE). The name and logo are not covered by the
licence: [`TRADEMARK.md`](TRADEMARK.md).
