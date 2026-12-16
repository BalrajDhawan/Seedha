# Keeping the public repo safe — owner checklist

Goal: anyone can read the code and suggest changes, but **nothing reaches `main` or a release unless Balraj approves it.** Do these once, before making the repo public. All are free.

## 1. Your GitHub account
- [ ] Turn on a passkey or 2-factor login (Settings → Password and authentication). Save the recovery codes offline.
- [ ] Don't add other admins. Collaborators (if any later) get "Write" at most, never "Admin".

## 2. Protect `main` (Settings → Rules → Rulesets → New branch ruleset, target `main`, Enforcement: Active)
- [ ] Restrict deletions
- [ ] Block force pushes
- [ ] Require a pull request before merging (required approvals: 1 for others' PRs; add yourself to the bypass list so you can merge your own PRs after checks pass)
- [ ] Require review from Code Owners (`.github/CODEOWNERS` lists only you)
- [ ] Dismiss stale approvals when new commits are pushed
- [ ] Require status checks to pass: `ci` and `codeql`
- [ ] Require linear history
- [ ] Add a second ruleset for tags `v*`: only you can create, nobody can delete or move them

## 3. Actions (Settings → Actions → General)
- [ ] "Require approval for all external contributors" before their workflows run
- [ ] Workflow permissions: **Read repository contents** (read-only token)
- [ ] Untick "Allow GitHub Actions to create and approve pull requests"

## 4. Security features (Settings → Code security) — all free for public repos
- [ ] Dependabot alerts + security updates: on
- [ ] Secret scanning + **push protection**: on
- [ ] Code scanning (CodeQL): on (the repo already has the workflow)
- [ ] Private vulnerability reporting: on (matches `SECURITY.md`)

## 5. Secrets and signing
- [ ] The Android signing key is never in GitHub, Google Drive, or chat. During development Expo (EAS) stores it. For public releases, either keep it EAS-managed or move it to your laptop + one offline backup (e.g., encrypted USB).
- [ ] Supabase **service role** key: only in Supabase dashboard / your local `.env`. Never in the app or repo. (The public "anon" key is fine to ship — row-level security protects the data.)
- [ ] If any secret is ever committed by mistake: rotate it immediately (making a new commit does not remove it from history).

## 6. Releases
- [ ] Build release APKs from a tagged commit (`v0.1.0` …) with EAS (or on your laptop) and upload them to GitHub Releases yourself.
- [ ] Paste the APK's SHA-256 and the signing certificate fingerprint into every release note.
- [ ] Link only to your Releases page from the README and website, and say "install only from here".

## 7. Name
- [ ] Keep `TRADEMARK.md` in the repo (forks may reuse code, not the name or logo).
- [ ] Optional later: register the name as a trademark once there's traction.
