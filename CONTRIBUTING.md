# Contributing

Thank you for helping! This is a small project run by one maintainer, so please read this page first — it
saves everyone time.

**In short:** open an issue before a big change, keep pull requests small, sign off every commit (`git commit
-s`), keep the safety rules intact, and never commit a key or personal data.

## Ground rules

- **Safety first.** The assistant taps inside other people's apps. The safety rules in `docs/PRD.md` (SAFE-1…6:
  ask before sending, only the people you named, never payments, never passwords or codes) are enforced twice —
  in TypeScript (`src/agent/safety/`) **and** in Kotlin (`modules/seedha-agent/android/.../guard/`). A change to a
  guard must change both layers and the shared tables in `tests/shared/*.tsv`, which both test suites read.
  Pull requests that weaken a guard are not merged.
- **Payments stay paused.** No code that completes or prepares a payment. No pricing, paywalls or credits.
- **No secrets, ever** — not in code, tests, examples or screenshots. Only `EXPO_PUBLIC_*` values may ship in the
  app. Use obviously fake values in tests. Found a leaked secret or a security problem? Follow `SECURITY.md`.
- **The app's name lives in `src/brand.ts` only.** Don't hard-code it in strings, identifiers or prompts.
- **Be kind.** `CODE_OF_CONDUCT.md` applies everywhere in this project.

## Sign your commits (DCO)

By signing off you state that you wrote the change or otherwise have the right to submit it under the
project's Apache-2.0 licence — the [Developer Certificate of Origin 1.1](https://developercertificate.org/).
Every commit in a pull request needs a line like this at the end of its message, with the same email as the
commit author:

```
Signed-off-by: Your Name <you@example.com>
```

`git commit -s` adds it for you. Forgot? `git rebase --signoff origin/main` and `git push --force-with-lease`.
The `dco` check on every pull request (`scripts/check-dco.sh`) fails without it. Check locally with
`npm run check:dco -- origin/main HEAD`. (Dependabot's pull requests are skipped. In the maintainer's own pull
requests only commits by the authors listed in `.github/dco-exempt-authors` are skipped — every other commit is
checked.)

## Run it on your computer

You need Node 22 and npm. For the Android app also a JDK 17 and the Android SDK (or use Expo's cloud builds).
On Windows the npm scripts work in any shell (they use `cross-env`), except `test:db` and `check:functions`,
which need bash (Git Bash or WSL).

```
npm ci
cp .env.example .env.local      # optional: your own Supabase project (see "Run your own copy" in README.md)
npm run web                     # the screens in a browser (native parts are simulated)
npm run android                 # a development build on an emulator or phone (needs the Android SDK)
```

Without `.env.local` the app has no backend: it shows a "no account server" screen and sends nothing. The
browser tests (`npm run test:web`) bring their own fake backend; for the full app use your own Supabase project
(`docs/SELF-HOSTING.md`, or `npx supabase start` locally).

## Tests (run them before you push)

| What | Command | Needs |
|---|---|---|
| Type-check | `npx tsc --noEmit` | — |
| Lint | `npm run lint` | — |
| Unit tests + phone simulator harness | `npm test` | — (scripted AI, no network) |
| Screens in a browser (Playwright) | `npm run test:web` | Chrome (or `npx playwright install chromium` and `PLAYWRIGHT_CHANNEL=chromium`) |
| Database + row-level security | `npm run test:db` | Docker, `psql` |
| Kotlin guards (JVM) | `npm run prebuild:android`, then `cd android && ./gradlew :seedha-agent:testDebugUnitTest` | JDK 17, Android SDK |
| Secret scan | `npm run scan:secrets` | Docker |
| Live AI stories (optional) | `GEMINI_API_KEY=… npm run test:live` | your own free Gemini key |

The same checks run on every pull request (`.github/workflows/ci.yml`), without any secrets.

## Commit messages

Conventional style, plus a tag that says whether the change needs a new APK:

```
fix(agent): stop after the second failed tap [ota]
feat(native): read the signing certificate [native]
```

- `[native]` — Kotlin, the config plugin, `app.config.ts`, `src/brand.ts`, a package with native code, icons,
  or an install hook in `package.json`. Needs a new APK.
- `[ota]` — everything else (screens, texts, prompts, TypeScript rules). Can ship over the air.

Not sure? `npm run fingerprint:against origin/main` tells you (see `docs/RELEASE.md`).

## Pull requests

1. For anything bigger than a small fix, open an issue first and describe the plan.
2. One topic per pull request; add or update tests with the code.
3. Fill in the pull request template. The checks must pass, and the maintainer reviews every change
   (`.github/CODEOWNERS`).
4. If you change behaviour, update the matching page in `docs/architecture/` and `docs/TRACEABILITY.md`.

## Where things are

`docs/architecture/README.md` explains the code (start with `overview.md`); `docs/architecture/folder-map.md`
lists every folder. Requirements with their IDs are in `docs/PRD.md`; decisions and their reasons in
`docs/DECISIONS.md`.
