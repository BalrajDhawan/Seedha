# Open source, checks and releases (M9)

**In short:** the code is Apache-2.0; the name and logo are reserved (`TRADEMARK.md`). Every pull request is
checked automatically by GitHub Actions — type-check, lint, all tests, a secret scan, a sign-off check and
CodeQL — with no secrets and a read-only token, so a stranger's pull request cannot steal anything. Only the
owner can change `main` (repository rules — his checklist is `../GITHUB-SECURITY.md`). Official APKs are built
only from release tags, signed with a key that never touches GitHub, and the app's About screen shows the
signing fingerprint so people can tell an official copy from a fake one.

Requirements: OSS-1 … OSS-7. Diagrams: [`../diagrams/release-flow.drawio`](../diagrams/release-flow.drawio)
([png](../diagrams/release-flow.png)), [`../diagrams/architecture.drawio`](../diagrams/architecture.drawio).

## Repository files
| File | What it does | Req. |
|---|---|---|
| `LICENSE`, `NOTICE` | Apache License 2.0 (canonical text, includes a patent licence); copyright "Balraj Dhawan" (QUESTIONS 25, answered on the owner's behalf; licence confirm at go-public) | OSS-1 |
| `TRADEMARK.md` | The name (today "Seedha", may change — it lives in `src/brand.ts`), logo, application id, official download places and fingerprint are reserved; checklist for renaming a fork | OSS-1 |
| `CONTRIBUTING.md` | Ground rules (safety in both layers, payments paused, no secrets, name only in `brand.ts`), DCO sign-off, running locally (Windows-friendly scripts via `cross-env`), tests, commit tags | OSS-1, OSS-6 |
| `CODE_OF_CONDUCT.md` | Contributor Covenant 2.1; reports to the contact address in `src/brand.ts` | OSS-6 |
| `SECURITY.md` | Private reports (GitHub private vulnerability reporting, or e-mail); what is wanted (safety-rule bypasses, prompt injection, key leaks, RLS, update / download tricks) and out of scope; 7-day reply | OSS-6 |
| `README.md`, `ROADMAP.md` | What it is, safety promises, **install only from official links** + how to check an APK, self-hosting, contributing; public roadmap (pricing: free now, any later decision is the owner's — PRD Phase 4–5; no promise either way) | OSS-4, OSS-6 |
| `.github/CODEOWNERS` | `* @BalrajDhawan` — every change needs the owner's review | OSS-2 |
| `.github/ISSUE_TEMPLATE/*`, `PULL_REQUEST_TEMPLATE.md` | Bug / idea forms (warn about personal data; security → private link); PR checklist (sign-off, tests, both safety layers, no secrets / pricing / hard-coded name, `[native]` / `[ota]`) | OSS-6 |
| `docs/SELF-HOSTING.md` | Own Supabase project, migrations, Edge Functions, auth URLs; builds without analytics (`EXPO_PUBLIC_ANALYTICS=off`) | OSS-5 |

## Checks on every pull request (`.github/workflows/`)
| Workflow / job | Runs | Notes |
|---|---|---|
| `ci` / `ci` | `npm ci`, `tsc --noEmit`, `npm run lint`, `npm test` (unit + phone simulator harness, scripted AI), legal texts up to date; on PRs a **native fingerprint report** (`fingerprint.mjs against origin/<base>`) in the job summary | ~5 min |
| `ci` / `web` | `npm run test:web` (Playwright on the web build, runner's Chrome, fake backend) | |
| `ci` / `db` | `npm run test:db` (migrations + RLS tests in a Supabase Postgres container) | |
| `ci` / `native` | `expo prebuild` + `./gradlew :seedha-agent:testDebugUnitTest` (Kotlin guards, JDK 17) | heaviest job |
| `ci` / `secrets` | gitleaks (Docker image pinned by digest) over the PR's commits; whole history on `main`. On PRs: a non-owner PR that changes `.gitleaksignore` fails; the checkout's `.gitleaksignore` is replaced by the target branch's copy (removed if `main` has none) before scanning, because gitleaks also reads it from the scanned folder; a PR-supplied `.gitleaks.toml` / `.gitleaks.config` / `.gitleaksrc` is refused; new `gitleaks:allow` markers fail unless the owner opened the PR (reviews M9-round1 SHOULD-2, round2 MUST-1). Still possible: an owner-opened PR can change the list (by design), and a PR can edit the workflow itself (Code Owner review) | OSS-5 |
| `ci` / `dco` | The checker (`scripts/check-dco.sh`) is read from the target branch: every commit needs a `Signed-off-by` trailer with its author's email. Dependabot PRs skipped by the verified PR author; in the owner's PRs only commits by `.github/dco-exempt-authors` (from the target branch) are skipped, every other commit is checked (DECISIONS M9 r2) | OSS-1 |
| `codeql` / `codeql` | CodeQL `javascript-typescript` + `actions`, `security-extended`, weekly too | OSS-3 |
| `release-verify` / `verify` | **manual only** (`workflow_dispatch`): tests on a tag, `APP_VERSION` = tag, `fingerprint:check --strict` against `native-fingerprint.json`. Never builds or signs | OSS-4 |

Safety of the workflows themselves: triggers are `pull_request` (never `pull_request_target`), `push` to
`main`, schedule or manual; the top-level `permissions: contents: read` (only the CodeQL job adds
`security-events: write`); `persist-credentials: false` on every checkout; no `secrets.*` anywhere; every
action pinned to a full commit SHA with the version in a comment; user-controlled values reach shell only
through `env:`. `tests/unit/openSource.test.ts` enforces the trigger / permission / secrets / pinning rules;
`actionlint` (Docker `rhysd/actionlint`) checks the syntax. Live AI tests stay manual (`npm run test:live`).

**Dependabot** (`.github/dependabot.yml`): npm weekly (Expo SDK packages patch-only — an SDK upgrade is a
hand-made task), GitHub Actions weekly (grouped; keeps the SHA pins current), sandbox Gradle monthly. Not
covered: the gitleaks image digest in `ci.yml` and `scripts/scan-secrets.sh` — update both by hand.

**Repository settings** (owner, `../GITHUB-SECURITY.md`, HUMAN-TODO 24): `main` ruleset (PRs only, required
checks `ci`, `web`, `db`, `native`, `secrets`, `dco`, `codeql`, Code Owner review, no force-push / deletion,
linear history), `v*` tag ruleset, approval for outside contributors' workflows, read-only default token,
SHA-pinning policy, Dependabot alerts, secret scanning + push protection, CodeQL advanced setup, private
vulnerability reporting, passkey / 2FA.

## Official builds and the signing fingerprint (OSS-4)
- Release: `NATIVE_BUILD` + 1 → `fingerprint:record` → tag `v…` → **release-verify** → EAS build from the tag
  → GitHub release with the APK's SHA-256 and the certificate fingerprint (`../RELEASE.md` section 6). The key
  stays with EAS or on the owner's laptop; no workflow holds it.
- About screen (`src/app/about.tsx`): the official fingerprint (`brand.officialSigningCertSha256`, a build-time
  constant; null = "Not published yet") next to the certificate this copy is signed with (native
  `getSigningCertSha256`, `SigningCert.kt`) → Match / Different / nothing to compare; the official download
  places (`brand.officialDownloadPrefixes`); how to check `sha256sum` / `apksigner`. The screen says plainly
  that a fake copy could fake this screen too — the real check is the file before installing.

## Secrets (OSS-5)
Only `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY` (public by design, RLS on every table),
optionally `EXPO_PUBLIC_SENTRY_DSN` and `EXPO_PUBLIC_ANALYTICS` reach the app. `.env*` (except
`.env.example`) and keystores are git-ignored. `npm run scan:secrets` (working tree) and `-- --history` (every
commit) run gitleaks locally; on 2026-12-21 both were clean (215 commits; one fake mock token ignored).

## Analytics transparency (OSS-7)
See `analytics.md` → "OSS-7 — What we collect": one switch for usage numbers and crash reports, off on the
phone first, saved per account.
