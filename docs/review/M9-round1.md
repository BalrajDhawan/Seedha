# Review M9 round 1
Verdict: CHANGES_REQUESTED

Branch `m9-open-source` @ 8f0760d, base `main` 138b170 (`git diff 138b170...HEAD`, 76 files). Scope: OSS-1 … OSS-7 (+ PRD §12), carried-forward 4/14/47/49/50/51/52.

Short version for the owner: the open-source groundwork is solid. The licence is the exact Apache-2.0 text, the GitHub checks are locked down properly, there are no secrets anywhere in the history, and the "What we collect" switch really does stop analytics and crash reports on the phone first. Two things need fixing before PASS:
1. When you switch analytics off while offline, the app never writes the "consent record" that the privacy policy and phone step 132 promise.
2. The public roadmap says a paid plan is "not planned". That contradicts the PRD (Phase 4–5 leaves it open for you to decide).

## Requirement matrix
| ID | Status | Evidence (file:line / test) | Note |
|---|---|---|---|
| OSS-1 Apache-2.0, TRADEMARK, DCO | ✅ | `LICENSE` (sha256 `cfc7749b…3d30` = canonical apache.org text, byte-identical); `NOTICE`; `TRADEMARK.md` (rename checklist matches `src/brand.ts` fields); `scripts/check-dco.sh`, `ci.yml:136-151`; `CONTRIBUTING.md:20-33` | I ran the DCO script in a throwaway repo: an unsigned commit fails, and an injected subject (`$(touch PWNED)`) is not executed. A spoofed `[bot]` author slips through (SHOULD-1). The copyright line (Q25) and the owner exemption (Q26) are still open with the owner. |
| OSS-2 only owner changes main | ✅ (repo side) | `.github/CODEOWNERS:2`; `docs/GITHUB-SECURITY.md` ruleset + required checks `ci, web, db, native, secrets, dco, codeql` (these match the job names) | The repository settings are owner steps (HUMAN-TODO 24). |
| OSS-3 PR checks | ✅ | `ci.yml`, `codeql.yml`, `dependabot.yml` | Triggers are `pull_request`/`push main`/`workflow_dispatch` only. Top-level `permissions: contents: read`; only the CodeQL job adds `security-events: write`. `persist-credentials: false` on every checkout. No `secrets.` anywhere. `${{ }}` values reach `run:` only through `env:`. On PRs the Gradle cache is read-only (`ci.yml:102`), and the npm cache is scoped per ref. All 5 action SHAs match their tags via `git ls-remote` (annotated tags for gradle/actions and codeql-action dereference to the pinned commit). gitleaks image is pinned by digest. actionlint (incl. shellcheck) reports nothing. Test: `openSource.test.ts` "every workflow…". Secret scanning, push protection and alerts are repository settings (HUMAN-TODO 24). |
| OSS-4 tagged releases, fingerprint, About, README warning | ✅ | `SigningCert.kt:18-30` (`GET_SIGNING_CERTIFICATES` + `signingInfo.apkContentsSigners`: correct on API 28+, returns the current signer after v3 rotation; the API 33 `PackageInfoFlags` overload is used); `PhoneAgentModule.kt:385-392` (returns empty on errors); `src/about/signing.ts`; `src/app/about.tsx`; `brand.officialSigningCertSha256: null` (no fake value; a test enforces "null or a real fingerprint"); `release-verify.yml` (`workflow_dispatch` only, tag regex validated before use, no keys, never builds or publishes); `docs/RELEASE.md` §6; README "Install — only from official links" | `SigningCertTest` (2), `about.spec.ts` (2). The real fingerprint is owner step HUMAN-TODO 22. |
| OSS-5 no secrets, self-host, analytics off | ✅ | `scan-secrets.sh`; CI job `secrets`; `.env.example` (only `EXPO_PUBLIC_*`); `docs/SELF-HOSTING.md`; `client.ts:169-178` `analyticsBuildDisabled` → no queue, and `analyticsKnownOn` false → no Sentry | gitleaks `--history`: 222 commits, no leaks. Working tree: no leaks. `.gitleaksignore`: one entry, the fake mock token, justified. My own grep for `sk-`, `AIza`, JWTs, `ghp_`, `sbp_` and PEM keys found nothing. The project ref/URL and EAS project id are allowed by design. `brand.contactEmail` is a personal Gmail address (earlier owner decision; flagged, not blocking). |
| OSS-6 community files | ✅ (repo side) | `README.md`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md` (Contributor Covenant 2.1), `SECURITY.md` (private advisory link + email fallback), `.github/ISSUE_TEMPLATE/*` (blank issues off, security link), `PULL_REQUEST_TEMPLATE.md`, `ROADMAP.md` | The demo GIF is a placeholder (HUMAN-TODO 23, needs the phone). ROADMAP contradicts the PRD (MUST-2). |
| OSS-7 What we collect + one switch | ⚠️ | `src/app/collect.tsx`, `src/analytics/{switch,flags,whatWeCollect}.ts`, `client.ts:141-157`, `privacyChoices.ts:30-36`, migration `20261221000000_m9_analytics_consent.sql` (additive; widens the CHECK constraint; RLS unchanged) | "Off" works on the phone first: the flag is saved per account and marked pending, then `Sentry.close()`, then the queue is cleared, then the server is told. While the switch is off or unknown, Sentry never starts (`analyticsKnownOn`). An offline "off" beats the server's older "on". The setting is bound to the account id (carried-forward 47 ✅). The column list is checked against the real row builders. But the offline path writes no consent record (MUST-1). |
| Carried fwd 4/14 cross-env | ✅ | `package.json:7-19` | `test:db`/`check:functions` stay bash, and CONTRIBUTING says so. |
| Carried fwd 50/51/52 | ✅ | `openSource.test.ts` eas.json test; `fingerprint.config.js`; `RELEASE.md` | |
| Carried fwd 49 (native crash after close) | ➖ | PHONE-CHECKLIST 130 | Can only be proven on the phone (checkpoint 4). |

## MUST fix (blocks PASS)
1. **[OSS-7] An "off" saved after an offline period is never logged as a consent record.** Where: `src/analytics/client.ts:146-150`. The pending sync path only runs `profiles.update({analytics_enabled})`; it never inserts `consents` (kind `analytics`). Only the online path in `privacyChoices.ts:35` does that. Why it matters: three places promise a record:
   - the privacy policy ("Your choice is saved with your account and logged as a consent record");
   - `docs/architecture/analytics.md:105`;
   - PHONE-CHECKLIST step 132, which checks "a consent record of kind `analytics`" after exactly this offline flow. That step will fail on the phone.

   Withdrawing consent is the record that matters most under DPDP/GDPR. Done looks like: when the pending "off" is confirmed by the server, the same request pair as `saveAnalyticsEnabled` is used (profile + `consents` insert, best effort). The offline e2e test (`collect.spec.ts:52`) or a unit test asserts that the consent insert happens. If you decide instead that a record is not needed here, the policy, analytics.md and step 132 must say so.
2. **[OSS-6 / scope] `ROADMAP.md:45-46` says "Not planned: … any paid plan inside the app."** PRD line 19 and "Phase 4–5" (line 168-170) keep pricing and paid plans open "only when Balraj decides". A public file in the repo must not make a business promise the owner hasn't made, and it contradicts the PRD. Done looks like either of these:
   - reword to match the PRD, e.g. "No pricing, plans or credits now; any later paid option (PRD Phase 4–5) is the maintainer's decision and the app stays open source"; or
   - get the owner's explicit approval recorded in QUESTIONS.md, and update the PRD note.

## SHOULD fix (doesn't block)
1. **[OSS-1] Anyone can skip the DCO check by pretending to be a bot.** `scripts/check-dco.sh:17-19` exempts any author email ending `[bot]@users.noreply.github.com`, and the author email is not verified. I confirmed it: an unsigned commit by `evil[bot]@users.noreply.github.com` passes. The effect is limited (sign-off is self-declared anyway), but the fix is easy: exempt by PR author instead, e.g. `if: … && github.event.pull_request.user.login != 'dependabot[bot]'` on the job, and drop the email exemption.
2. **[OSS-3/5] A PR can hide its own secret from the scan.** The `secrets` job uses the PR's own `.gitleaksignore` (`ci.yml:128-131`), and gitleaks would also pick up a `.gitleaks.toml` added by the PR. Either can suppress findings in that same PR. Read the ignore file from the base commit (`git show "$BASE_SHA:.gitleaksignore"`) and pass `--config` explicitly or refuse a PR-supplied `.gitleaks.toml`. GitHub push protection (owner setting) is the main defence. This is the backstop.
3. **[Docs] `src/analytics/whatWeCollect.ts:4` points to `tests/unit/whatWeCollect.test.ts`, which does not exist.** The check lives in `tests/unit/openSource.test.ts:205-222`.
4. **[OSS-7 list accuracy]** The device row also sends `platform` and `last_seen_at` (`src/backend/device.ts:35,40`). The "This phone" item and the privacy-policy table say only "install id, maker/model, Android version, app version". Add "when the app was last opened".
5. **[OSS-6 README accuracy]** README "'Fully automatic' has a 3-second Undo": the Undo countdown can be switched off (`src/agent/confirm.ts:12` "if Undo is on"). Say "a 3-second Undo (on by default)".
6. **[OSS-1] The owner exemption skips the DCO check for every commit in an owner-opened PR.** That includes commits taken over from a contributor's PR (`ci.yml:139`). Either note in CONTRIBUTING/GITHUB-SECURITY that the maintainer only opens PRs for his own commits, or let the script exempt only commits whose author is the owner.
7. The privacy policy is now version 2026-12-21, but `CONSENT_VERSION` is still 2026-12-19. That's fine, because the change only adds a way to opt out and the policy is a draft. Record in DECISIONS that it deliberately doesn't trigger a new consent, so a later reader doesn't take it for an oversight.
8. `TRADEMARK.md:50` says "Ask in a GitHub discussion". Discussions are not in the settings checklist. Either enable them in HUMAN-TODO 24 or say "issue".

## Questions for the owner (product decisions only)
- Q25 (open): the copyright line in NOTICE and confirming Apache-2.0. The licence text itself is correct.
- Q26 (open): the owner exemption from DCO. Reviewer view: keeping it is reasonable, since Claude cannot certify the DCO and the owner holds the copyright, provided SHOULD-6 is handled.
- ROADMAP paid-plan wording (MUST-2): do you want to rule out a paid plan publicly now, or keep it open as the PRD says?
- `brand.contactEmail` is a personal Gmail address in a public repo and app (an earlier decision). Consider a dedicated project address before going public. Not blocking.

## Commands run and results
- `npx tsc --noEmit`: exit 0
- `npm run lint` (`--max-warnings=0`): exit 0
- `npm test` (GEMINI_API_KEY set): 35 suites, 1787 tests passed, exit 0
- `npm run test:web` (Playwright): 86 passed, exit 0 (incl. `collect.spec.ts` 4, `about.spec.ts` 2)
- `npm run test:db`: all suites passed, incl. "m9 analytics consent: all checks passed", exit 0
- Kotlin: `./gradlew --no-daemon :seedha-agent:testDebugUnitTest` (ANDROID_HOME=/opt/android-sdk): BUILD SUCCESSFUL, 89 tests, 0 failures (`SigningCertTest` 2/2)
- `npm run scan:secrets -- --history`: 222 commits, no leaks. `npm run scan:secrets` (working tree): no leaks
- `docker run rhysd/actionlint` on `.github/workflows`: no findings
- `git ls-remote` tag check: checkout v7.0.1 `3d3c42e5…`, setup-node v7.2.0 `8fccf151…`, setup-java v6.3.0 `d1374f8a…`, gradle/actions v6.5.0 `e8fca55a…` (peeled), codeql-action v4.39.7 `536ab0cf…` (peeled). All match.
- DCO script in a temp repo: the spoofed bot commit passed (SHOULD-1). A subject containing `$(…)` was not executed. Sign-off email matching ignores case.
- Automatic publishing or deploying: none. No workflow builds, signs, publishes, deploys or changes repository settings. `release-verify` runs only when started by hand. No npm `pre`/`post` install hooks. No EAS builds were run.
