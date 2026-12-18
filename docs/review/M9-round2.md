# Review M9 round 2
Verdict: CHANGES_REQUESTED

Branch `m9-open-source` @ bd87879. Changes since round 1 (8c0583d): 594fb6d, 793b9ac, 37ce724, bd87879 (24 files). I re-checked every round-1 item.

Short version for the owner: both round-1 blockers are fixed. Switching analytics off while offline now leaves a consent record once you are back online, and the roadmap no longer promises anything about pricing. One new blocker came from the secret-scan change. The docs say a pull request can no longer hide its own leaked key from the scan, but I tested it and it still can (one-line fix). Everything else passed.

## Round-1 items
| Item | Status | Evidence | Note |
|---|---|---|---|
| MUST-1 offline "off" logs a consent record | ✅ | `src/analytics/client.ts:57-68` (pending path calls `saveAnalyticsEnabled`, which updates the profile and then inserts the `consents` row; `confirmSynced` only on success); `src/backend/privacyChoices.ts:32-40` (the consent insert is best effort and never throws) | Unit test `openSource.test.ts:118-141` (exactly one `{kind:'analytics', accepted:false}` record). e2e `collect.spec.ts:71-72` polls the fake backend's `consents`. Step 132 now matches the code. |
| MUST-2 ROADMAP pricing | ✅ | `ROADMAP.md:43-52` ("free in the current plan … any paid option is the maintainer's decision … PRD Phase 4–5"); `feature_request.yml:19` no longer says "any paid plan" or rules out the iPhone | Matches PRD lines 19 and 168-170. No promise either way. |
| SHOULD-1 spoofable bot exemption | ✅ | `ci.yml:150` skips the job by `github.event.pull_request.user.login != 'dependabot[bot]'` (verified by GitHub); the email exemption is removed from `check-dco.sh` | Temp-repo run: a `evil[bot]@users.noreply.github.com` commit now fails, with and without `DCO_EXEMPT_EMAILS`. |
| SHOULD-6 owner-PR blanket skip | ✅ | `ci.yml:165-176` + `scripts/check-dco.sh:19-26` + `.github/dco-exempt-authors` | `DCO_EXEMPT_EMAILS` is set only when `author_association == 'OWNER'`. The checker and the list are read from `BASE_SHA`, falling back to the PR's copy only while the base lacks them (the first PR). Matching ignores case. Temp-repo run: an exempt `NoReply@Anthropic.com` commit is skipped, and another unsigned commit in the same run still fails. **About the list:** anyone can set a commit's author email, but the list is used only in PRs the owner opens himself, so a stranger cannot use it unless the owner pushes their commit under his own PR. That is acceptable, and the remaining limit is documented in GITHUB-SECURITY.md. See SHOULD-1 below for the owner's own address. |
| SHOULD-2 PR can hide its own secret | ❌ | `ci.yml:121-148` | See MUST-1. The base-branch ignore file is passed with `--gitleaks-ignore-path`, but gitleaks **also loads `<source>/.gitleaksignore`** from the checked-out PR. Refusing PR configs and refusing new `gitleaks:allow` markers in non-owner PRs both work. |
| SHOULD-3 stale test path | ✅ | `src/analytics/whatWeCollect.ts:4` | |
| SHOULD-4 device columns | ✅ | `whatWeCollect.ts:79-84` (`columns` incl. `platform`, `last_seen_at`); privacy policy table + `texts.generated.ts` regenerated | New test `openSource.test.ts:228-236` parses the real `devices` upsert and requires every column to be listed. |
| SHOULD-5 README Undo | ✅ | `README.md:29` "(on by default; it can be switched off)" | |
| SHOULD-7 CONSENT_VERSION | ✅ | `docs/DECISIONS.md` M9 round 2 entry | The reasoning is sound: no new data is collected, so a later change that collects more must bump the version. |
| SHOULD-8 TRADEMARK | ✅ | `TRADEMARK.md:47` → issues / SECURITY.md | |
| Q25 / Q26 (answered by the watcher on the owner's behalf) | ✅ | `NOTICE:2-3` "Copyright 2026 Balraj Dhawan (and the contributors …)"; licence confirmation kept as HUMAN-TODO 24 step 8; QUESTIONS 25/26 answered | Apache-2.0 `LICENSE` is unchanged (canonical). |

## Requirement matrix
| ID | Status | Evidence | Note |
|---|---|---|---|
| OSS-1 | ✅ | LICENSE (canonical), NOTICE, TRADEMARK, DCO job + script + exempt list | |
| OSS-2 | ✅ (repo side) | CODEOWNERS, GITHUB-SECURITY.md | The repository settings are owner steps (HUMAN-TODO 24). |
| OSS-3 | ⚠️ | `ci.yml`, `codeql.yml`, `dependabot.yml` | `pull_request` only, read-only token, SHAs unchanged since round 1 and verified then, actionlint clean. The secret-scan protection is weaker than documented (MUST-1). |
| OSS-4 | ✅ | unchanged since round 1 | |
| OSS-5 | ✅ | gitleaks history (227 commits) and working tree: no leaks | |
| OSS-6 | ✅ (repo side) | README, CONTRIBUTING, CoC, SECURITY, templates, ROADMAP | The demo GIF is HUMAN-TODO 23. |
| OSS-7 | ✅ | see MUST-1/SHOULD-4 rows above | |

## MUST fix (blocks PASS)
1. **[OSS-3 / OSS-5, docs ≠ behaviour] A pull request can still hide its own leaked secret by adding its fingerprint to `.gitleaksignore`.**
   - **Where:** `.github/workflows/ci.yml:143-146`.
   - **What I ran:** a throwaway repo, the pinned gitleaks image v8.30.1, and a fake `ghp_` token committed:
     - with an empty ignore file passed as `--gitleaks-ignore-path /gitleaksignore`: "leaks found: 1";
     - after committing that finding's fingerprint to the repo's own `.gitleaksignore`, same command, same empty base list: "no leaks found".
   - **Why:** gitleaks also loads `.gitleaksignore` from the scanned source directory (`/repo`, the PR checkout).
   - **Why it matters:** DECISIONS (M9 round 2, SHOULD-2), `docs/architecture/open-source.md:33` and GITHUB-SECURITY.md all say the ignore list is read from the target branch so a PR cannot hide its findings. That protection does not exist yet.
   - **Done looks like:** before the PR scan, replace the workspace file with the base copy (`cp "$IGNORE" .gitleaksignore`). Alternatively, or as well, fail non-owner PRs whose diff touches `.gitleaksignore`, as is already done for `gitleaks:allow`. Re-run the experiment above, or describe it in the decision log. If you choose not to fix it, correct the three docs instead.

## SHOULD fix (doesn't block)
1. **[Q26] The owner's own commit addresses are not in `.github/dco-exempt-authors` yet.** The history shows his commits as `BalrajDhawan@users.noreply.github.com` and `84228622+BalrajDhawan@users.noreply.github.com`. These are GitHub's public no-reply addresses, not personal data. Q26 says to exempt the owner's own commits, but today a commit he makes (e.g. a web-UI edit) in his own PR fails `dco` unless signed off. HUMAN-TODO 24 step 7 leaves this to him. Adding these two lines now would do what he answered and avoid a surprise red check.
2. The `secrets` step checks for `.gitleaks.toml` etc. only in the merge checkout. That's fine today because `main` has none. If the maintainer ever adds one to `main`, every PR fails. Add a comment saying so (or compare with the base) so a future reader isn't confused.

## Questions for the owner (product decisions only)
- None new. The licence confirmation (Apache-2.0 vs GPL-3.0) stays as HUMAN-TODO 24 step 8, as he asked.

## Commands run and results
- `npx tsc --noEmit`: exit 0
- `npm run lint`: exit 0
- `npm test` (GEMINI_API_KEY set): 35 suites, 1788 tests passed, exit 0
- `npm run test:web`: 86 passed, exit 0
- `npm run test:db`: all 6 suites passed (incl. m9 analytics consent), exit 0
- Kotlin `./gradlew --no-daemon :seedha-agent:testDebugUnitTest`: BUILD SUCCESSFUL (up to date; no Kotlin change since round 1's 89/89)
- actionlint (Docker, incl. shellcheck): no findings
- `npm run scan:secrets -- --history`: 227 commits, no leaks. `npm run scan:secrets`: no leaks
- DCO script in a temp repo: the spoofed bot commit fails; a listed author is skipped only with `DCO_EXEMPT_EMAILS`; an unlisted commit in the same run still fails
- gitleaks ignore experiment (MUST-1): the repo's own `.gitleaksignore` suppresses the finding even when CI passes a different ignore file
- No EAS builds; no workflow publishes, deploys or changes settings (unchanged)
