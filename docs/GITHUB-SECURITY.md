# Keeping the public repo safe — owner checklist

Goal: anyone can read the code and suggest changes, but **nothing reaches `main` or a release unless Balraj approves it.** Do these once, before making the repo public. All are free. (Order and the go-public steps: `docs/HUMAN-TODO.md` item 24.)

**Already in the repository (M9):** `.github/CODEOWNERS` (you own everything), `.github/workflows/ci.yml` (jobs `ci`, `web`, `db`, `native`, `secrets`, `dco`), `.github/workflows/codeql.yml` (job `codeql`), `.github/workflows/release-verify.yml` (started by hand only), `.github/dependabot.yml`, issue / pull-request templates, `SECURITY.md`. Every workflow runs on `pull_request` (never `pull_request_target`), has a read-only token by default, needs no secrets, and pins every action to a full commit SHA.

## 1. Your GitHub account
- [ ] Turn on a passkey or 2-factor login (Settings → Password and authentication). Save the recovery codes offline.
- [ ] Don't add other admins. Collaborators (if any later) get "Write" at most, never "Admin".

## 2. Protect `main` (Settings → Rules → Rulesets → New branch ruleset, target `main`, Enforcement: Active)
- [ ] Restrict deletions
- [ ] Block force pushes
- [ ] Require a pull request before merging (required approvals: 1 for others' PRs; add yourself to the bypass list so you can merge your own PRs after checks pass)
- [ ] Require review from Code Owners (`.github/CODEOWNERS` lists only you)
- [ ] Dismiss stale approvals when new commits are pushed
- [ ] Require status checks to pass: `ci`, `web`, `db`, `native`, `secrets`, `dco`, `codeql` (they appear in the list after they have run once — open or update any pull request first). Also tick "Require branches to be up to date before merging".
- [ ] `dco`: outside contributors must sign off every commit (`git commit -s`, CONTRIBUTING.md). In **your** pull requests, commits by the addresses in `.github/dco-exempt-authors` are skipped (Claude's commits; add your own git email there once, via a normal PR); any other commit in your PR — e.g. one taken over from a contributor — is still checked. Dependabot PRs are skipped (DECISIONS M9)
- [ ] Changes to `.github/` and `scripts/` in someone else's pull request deserve a careful look: a pull request runs its own version of the workflow files (the `dco` checker and its exempt list are read from `main`; the secret scan uses `main`'s `.gitleaksignore`, replacing the PR's copy, and fails outside contributors' PRs that change it, add a gitleaks config or add `gitleaks:allow` — but a changed workflow file could skip all of this)
- [ ] Require linear history (then merge pull requests with "Squash and merge" or "Rebase and merge"; merge commits are refused)
- [ ] Add a second ruleset for tags `v*`: only you can create, nobody can delete or move them

## 3. Actions (Settings → Actions → General)
- [ ] "Require approval for all external contributors" before their workflows run
- [ ] Actions permissions: "Allow BalrajDhawan, and select non-BalrajDhawan, actions and reusable workflows" → allow actions created by GitHub, and these: `gradle/actions/setup-gradle@*` (the others are GitHub's own: `actions/checkout`, `actions/setup-node`, `actions/setup-java`, `github/codeql-action`)
- [ ] Tick **"Require actions to be pinned to a full-length commit SHA"** (the workflows already do)
- [ ] Workflow permissions: **Read repository contents** (read-only token)
- [ ] Untick "Allow GitHub Actions to create and approve pull requests"

## 4. Security features (Settings → Code security) — all free for public repos
- [ ] Dependabot alerts + security updates: on
- [ ] Secret scanning + **push protection**: on
- [ ] Code scanning (CodeQL): on — choose **Advanced** setup (the repo already has `codeql.yml`; "Default" setup would run a second copy)
- [ ] Private vulnerability reporting: on (matches `SECURITY.md`)

## 5. Secrets and signing
- [ ] The Android signing key is never in GitHub, Google Drive, or chat. During development Expo (EAS) stores it. For public releases, either keep it EAS-managed or move it to your laptop + one offline backup (e.g., encrypted USB).
- [ ] Supabase **service role** key: only in Supabase dashboard / your local `.env`. Never in the app or repo. (The public "anon" key is fine to ship — row-level security protects the data.)
- [ ] If any secret is ever committed by mistake: rotate it immediately (making a new commit does not remove it from history).

## 6. Releases
- [ ] Build release APKs from a tagged commit (`v0.1.0` …) with EAS (or on your laptop) and upload them to GitHub Releases yourself.
- [ ] Before building: Actions → **release-verify** → Run workflow with the tag (tests pass, version matches, native fingerprint matches the recorded one). It never builds or signs anything.
- [ ] Paste the APK's SHA-256 and the signing certificate fingerprint into every release note (and once into `src/brand.ts` → `officialSigningCertSha256`, HUMAN-TODO 22, so the About screen shows it).
- [ ] Link only to your Releases page from the README and website, and say "install only from here".

## 7. Name
- [ ] Keep `TRADEMARK.md` in the repo (forks may reuse code, not the name or logo).
- [ ] Optional later: register the name as a trademark once there's traction.
