# Review M9 round 3
Verdict: PASS

Branch `m9-open-source` @ 696d8dd. Changes since round 2 (04b42eb): 86ac296, 696d8dd. These change only `ci.yml`, `.github/dco-exempt-authors` and docs. No app code changed, so the round-2 results for test:web, test:db and Kotlin still stand.

Short version for the owner: the round-2 blocker is fixed. I reproduced the attack again, with the exact CI script and the pinned scanner. A pull request can no longer hide a leaked key by adding it to the "known harmless" list. Outside contributors also can't change that list, bring their own scanner settings, or add "allow" markers. Your own GitHub addresses are now exempt from the sign-off check. Nothing blocks merging.

## Round-2 items
| Item | Status | Evidence | Note |
|---|---|---|---|
| MUST-1 PR can hide its own leak via `.gitleaksignore` | ✅ | `.github/workflows/ci.yml:132-146` | Reproduced: I extracted the real `run:` block of the `secrets` step with js-yaml and ran it with `bash -e` (as Actions does) in scratch repos, using the pinned gitleaks v8.30.1 digest. Results below. |
| SHOULD-1 owner addresses in the DCO exempt list | ✅ | `.github/dco-exempt-authors:10-11` | These are GitHub no-reply addresses, which match the history (2 non-merge commits). They are public, not personal data. HUMAN-TODO 24 step 7 updated. |
| SHOULD-2 comment on the config-refusal check | ✅ | `ci.yml:141-142` | |

### MUST-1 reproduction (pinned image `ghcr.io/gitleaks/gitleaks@sha256:c00b6bd0…` v8.30.1)
| Scenario | Result |
|---|---|
| (a) Owner-opened PR adds a fake `ghp_` token plus its fingerprint to its own `.gitleaksignore`. main has an unrelated ignore list. | The workspace file is overwritten with main's copy. **"leaks found: 1", exit 1** |
| (a2) Same, but main has no `.gitleaksignore` | The PR's file is removed before scanning. **"leaks found: 1", exit 1** |
| (a3) Control: the same repo scanned the old way (PR's ignore file left in the checkout) | "no leaks found". This confirms the scenario really exercises the bypass. |
| (b) Non-owner PR changes `.gitleaksignore` | `::error::.gitleaksignore may only be changed by the maintainer…`, exit 1 |
| (c) PR adds `.gitleaks.toml` (owner and non-owner) | `::error::.gitleaks.toml is not allowed in pull requests…`, exit 1 (both) |
| (d) Non-owner PR adds a `gitleaks:allow` marker | `::error::New 'gitleaks:allow' markers need the maintainer…`, exit 1 |
| (e) Clean non-owner PR, main has an ignore list | "no leaks found", exit 0 (no false failure) |

**The step itself:**
- **No injection:** every `${{ }}` value (`IS_PR`, base/head SHA, `author_association`) reaches the script only through `env:`, and all expansions are quoted.
- **Fork PRs:** `pull_request` checks out `refs/pull/N/merge` with `fetch-depth: 0`, whose parents are the base and head commits, so `git show "$BASE_SHA:…"` and `git diff "$BASE_SHA" "$HEAD_SHA"` both resolve. No token or secret is needed.
- **Missing file on main:** handled, as (a2) shows.
- **Side effect:** the step overwrites `.gitleaksignore` in the workspace. It is the last step of its job, so nothing later reads the changed file.

**Docs:** these describe exactly what holds:
- DECISIONS "M9 round 3" (correction of round 2, the four rules, what remains possible by design);
- `docs/architecture/open-source.md:33`;
- `docs/GITHUB-SECURITY.md` (PR review checklist line).

They also name the limits by design: an owner-opened PR may change the list, and any PR can edit the workflow file itself, so Code Owner review is the defence. See SHOULD-2 for one detail to add.

## Requirement matrix
| ID | Status | Note |
|---|---|---|
| OSS-1 | ✅ | LICENSE canonical; NOTICE "Copyright 2026 Balraj Dhawan"; DCO with verified-author exemptions; licence confirmation = owner step (HUMAN-TODO 24 step 8) |
| OSS-2 | ✅ (repo side) | Settings = owner steps (HUMAN-TODO 24) |
| OSS-3 | ✅ | `pull_request` only, read-only token, SHA-pinned actions (verified round 1), actionlint clean, secret scan can't be suppressed from inside a PR (above) |
| OSS-4 | ✅ | Unchanged since round 1. The real fingerprint = HUMAN-TODO 22; the phone check is at checkpoint 4. |
| OSS-5 | ✅ | gitleaks history (230 commits) and working tree: no leaks |
| OSS-6 | ✅ (repo side) | Demo GIF = HUMAN-TODO 23 |
| OSS-7 | ✅ | Unchanged since round 2 (consent record on the offline path, device columns listed) |

## MUST fix (blocks PASS)
None.

## SHOULD fix (doesn't block)
1. **Use the merge base in the two diff checks.** `ci.yml:134` and `ci.yml:144` use `git diff "$BASE_SHA" "$HEAD_SHA"`, a two-dot diff against main's *current* tip. If main changes `.gitleaksignore`, or removes a `gitleaks:allow` line, after a contributor branched, that contributor's PR fails even though it changed nothing. This fails safe (a rebase fixes it), but it would confuse a newcomer. Fix: `git diff "$BASE_SHA...$HEAD_SHA"` (three dots, changes since the fork point).
2. **Say how the owner silences a false positive.** The docs say the owner "may change the list" in his own PRs. Because the scan always uses main's copy, an entry added in the same PR has no effect until it is merged, and that PR's own `secrets` check still fails. For a false positive inside his own PR, the working route is an inline `gitleaks:allow` marker, which is allowed for owner PRs. One sentence in `open-source.md` or GITHUB-SECURITY.md saves a surprise.

## Questions for the owner (product decisions only)
None new. Still open as owner steps: the licence confirmation at go-public time (HUMAN-TODO 24 step 8), the signing fingerprint (22), the demo GIF (23), and the repository settings (24).

## Commands run and results
- `npx tsc --noEmit`: exit 0
- `npm run lint`: exit 0
- `npm test` (GEMINI_API_KEY set): 35 suites, 1788 tests passed, exit 0
- actionlint (Docker, incl. shellcheck): no findings, exit 0
- `npm run scan:secrets -- --history`: 230 commits, no leaks. `npm run scan:secrets`: no leaks
- `secrets` step reproduction, scenarios (a)–(e) above: as expected
- Not re-run: test:web, test:db and Kotlin, because no app code, migration or Kotlin changed since round 2. Round 2 results: 86 passed, all 6 DB suites passed, BUILD SUCCESSFUL.
- No EAS builds; no workflow publishes, deploys or changes settings.
