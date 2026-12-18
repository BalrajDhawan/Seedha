# Status

**In plain words:** Milestones 0, 1, 2, 3 and 4 have passed review. M0 (the app skeleton, the Android "eyes and hands", the practice app and the test setup) is merged into `main`. M1 (sign-in with Google or email, the consent screen, export/delete my data, privacy policy and terms, and the server database) is merged into `main` via PR #2. The server is live (database + two server functions on the Mumbai project) and both phone apps are built (links below). Nothing has run on a real phone yet: phone checkpoint 1 is waiting on you. M2 (permission setup screens, sample commands, text and display settings) passed review in round 2 and is merged into `main` via PR #4 (1111f4d). M3 (AI connection) passed review in round 2 and is merged into `main` via PR #5 (7cfd87b): you can choose an AI (Gemini, OpenAI or Claude with your own key), test it, and let it do the practice task. "Continue with ChatGPT" is built but stays switched off until it is tried with a ChatGPT Plus account on your phone. **M4 (agent core) passed review in round 2** (`docs/review/M4-round2.md`) on `m4-agent-core`, with a short round 3 of polish before the phone build: typing a command and pressing Start now really does the task in other apps (details in the M4 section below). Next: you merge, then we build the APK for phone checkpoint 2. **M5 (safety) round 8 is built** on `m5-safety` following **your decision to pause payments** (QUESTIONS 16); round 7's review found 2 holes, both closed (see below), and it waits for a final fresh review: you choose Ask first or Fully automatic (with a 3-second Undo) for messages, calls and deleting; people you didn't name, forwarding and privacy settings always ask; **payment tasks are refused, payment / UPI / bank / wallet apps are never opened, and any screen that shows money stops the task**; codes and passwords are never touched; and every rule is checked a second time inside the Android part (details in "M5 round 7" below).

| | |
|---|---|
| Current milestone | All milestones M0–M9 **PASS** and merged (M9 via PR #11, 868c463). Phone checkpoints 1–4 with build 2 (owner), then Loop B — QA |
| M0 | **PASS** (`docs/review/M0-round2.md`), merged to `main` via PR #1. Phone checkpoint 1 not yet run |
| M1 | **PASS** (`docs/review/M1-round2.md`), merged to `main` |
| Branch | `m2-permissions` merged via PR #4 (1111f4d). `m3-ai` merged via PR #5 (7cfd87b). `m4-agent-core` merged via PR #6 (4d0e42c). M5 on `m5-safety`. |
| M2 | Round 1: CHANGES_REQUESTED (`docs/review/M2-round1.md`); round 2: **PASS** (`docs/review/M2-round2.md`). **M2 as a whole needs a new APK**: some commits are tagged `[ota]`, but their JS uses the new native permission functions, so it only works together with the new native build |
| M3 | Round 1: CHANGES_REQUESTED (`docs/review/M3-round1.md`); round 2: **PASS** (`docs/review/M3-round2.md`). **Needs a new APK** (expo-secure-store + sign-in listener are native) |
| M4 | Round 1: CHANGES_REQUESTED (`docs/review/M4-round1.md`); round 2: **PASS** (`docs/review/M4-round2.md`); round 3: polish, CHANGES_REQUESTED (payment regression, `docs/review/M4-round3.md`); round 4: fixed, **PASS** (`docs/review/M4-round4.md`). Built (section "M4 — Agent core" below). **Needs a new APK** (new native parts: open link/intent, Confirm/Cancel on the pill, result notification, "switch is on" flag) |
| M5 | Round 1: CHANGES_REQUESTED (`docs/review/M5-round1.md`, 5 MUST); round 2: CHANGES_REQUESTED (`docs/review/M5-round2.md`, 2 MUST); round 3: CHANGES_REQUESTED (`docs/review/M5-round3.md`, 1 MUST); round 4: CHANGES_REQUESTED (`docs/review/M5-round4.md`, 1 MUST); round 5: CHANGES_REQUESTED (`docs/review/M5-round5.md`, 1 MUST); round 6 (extra, QUESTIONS 15): CHANGES_REQUESTED (`docs/review/M5-round6.md`); **round 7: payments paused by the owner** — the payment exceptions were removed instead of fixed (see "M5 round 7" below); round 7 review: CHANGES_REQUESTED (`docs/review/M5-round7.md`, 2 MUST); **round 8: fixed — final fresh review PASS** (`docs/review/M5-round8.md`). **Needs a new APK** (native safety guard incl. `MoneyGuard`, Undo countdown, grants, withheld screens, code hiding) |
| M6 | Round 1: CHANGES_REQUESTED (`docs/review/M6-round1.md`, 3 MUST); round 2: CHANGES_REQUESTED (`docs/review/M6-round2.md`, 1 MUST); round 3: **PASS** (`docs/review/M6-round3.md`); polish (repeat rule narrowed to actions done before a question): **PASS** (`docs/review/M6-round3b.md`). **Needs a new APK** (speech recognition, text-to-speech, shortcuts / Ask notification / long-press home, bringing the app forward for a question) |
| M7 | Round 1: CHANGES_REQUESTED (`docs/review/M7-round1.md`, 1 MUST: privacy texts); round 2: CHANGES_REQUESTED (`docs/review/M7-round2.md`, 1 MUST: duplicate crash-reporting start); round 3: **PASS** (`docs/review/M7-round3.md`). Round 1 built (usage counting, My usage, analytics rows with an offline queue, owner-only admin views, Sentry crash reports behind a DSN. **Needs a new APK** for crash reports (Sentry SDK is native); everything else is JS + two new database migrations (not yet on the hosted project) |
| M8 | Round 1: CHANGES_REQUESTED (`docs/review/M8-round1.md`, 2 MUST); round 2: **PASS** (`docs/review/M8-round2.md`). Built (section "M8" below): over-the-air updates (beta / production), critical updates never mid-task, "Update needed" screen + banner, fingerprint runtime + check script, RELEASE.md. **Needs a new APK** (expo-updates; build number 2) — the combined M6 + M7 + M8 build at the next phone checkpoint |
| M9 | Round 1: CHANGES_REQUESTED (`docs/review/M9-round1.md`, 2 MUST); round 2: CHANGES_REQUESTED (`docs/review/M9-round2.md`, 1 MUST: secret-scan ignore file); round 3: **PASS** (`docs/review/M9-round3.md`). **Needs a new APK** (About screen reads the signing certificate natively; version 0.9.0) — goes into the combined build 2 for phone checkpoint 4 |
| Next | Owner: phone checkpoints 1–4 with build 2 (HUMAN-TODO 26) and a debug report; Loop B — QA (`docs/qa/TEST-CASES.md`, QA reports until GO) |

## QA round 4 fixes (QA report round 4 = conditional GO, live pending)
**In plain words:** buttons named only by an internal code (like "iv_right") now count as unlabelled and ask in chat apps; more ways of asking for money in a message are refused ("kindly arrange 5000", "500 bhijwa do", "Rahul ko bolo 500 chahiye"); card numbers split by words or long dot runs are caught; a send with several filled text boxes always asks, even in Fully automatic. The final live AI run is still to do.

## Fix round 5d (review `docs/review/QA-fix-round5c.md`)
**In plain words:** inside a marked message, times, room numbers, scores and dates are ignored; a remaining amount is refused if the message is very short ("Send Rahul: 500?") or asks for it ("can you spare 500", "500 mil sakte hain?"). Everyday messages like "Send Mom: please call me at 5" or "Send Rahul: room 304, please come" go through.

## Fix round 5c (review `docs/review/QA-fix-round5b.md`)
**In plain words:** to close money loopholes, a "send / give / tip …" command with a number is refused unless the message is written after a colon, in quotes, or after "ki / that" — e.g. say "Send Rahul: the 2024 report is ready" instead of "Send Rahul the 2024 report". Inside such a message, "500 chahiye", "500 lauta de", "please 500" and "500 is due" are refused (QUESTIONS 37 — answered by you: "OK, marked only").

## Fix round 5 (review `docs/review/QA-fix-round5.md`)
**In plain words:** card numbers written with any kind of space, dash or invisible filler are caught on the Android side too. Ordinary messages with numbers ("Send Mom: I'll be home by 7", "Mummy ko message bhejo ki main 7 baje aaunga") work again, while "Send Rahul: 500" or "Tip Rahul 50" stay refused (QUESTIONS 37). Email questions name To / Subject / Body; more messenger apps are covered.

## QA round 3 fixes (from QA report round 3 = NO-GO)
**In plain words:** the "Send" question now shows the message that will really be sent — if there are several filled text boxes it lists them all and says it can't tell which one goes; long or space-padded messages show their start and end. A button without any label in a chat app (or next to a typed message) asks first. Card numbers in full-width or Arabic digits, or split by invisible characters, are never typed. More sign-in prompts ("Confirm login", "Unusual sign-in activity" …) always ask. "Rahul ko paanch sau bhejo", "Tip Rahul 50" are refused. Needs a new APK for the Android half.

## Fix round 4c
**In plain words:** a button or switch without any label is now described by what is next to it ("the switch next to “Two-step verification”"), never with the assistant's words in quotes; "send … to Mom" / "call Papa" wording appears only on real Send / Call buttons; Hindi "साइन इन का प्रयास" prompts always ask.

## Fix round 4b (review `docs/review/QA-fix-round4b.md`)
**In plain words:** the confirmation question no longer guesses what a button is; it quotes it and says why it asks — e.g. "tap “Papa Yesterday Call me” in WhatsApp (it mentions “call”)". Sign-in approval prompts are now recognised whatever their length or layout. Bitget and Exodus count as crypto apps.

## QA fix round 4 (review `docs/review/QA-fix-round4.md`)
**In plain words:** sign-in approval screens ("Trying to sign in?", "Was this you?", "New login") now always ask before any button is pressed, in every mode. Opening a WhatsApp chat whose last message mentions a call still asks, but the question now says exactly that ("open the chat “Papa” in WhatsApp (its last message mentions a call)") instead of "call someone" — you can choose a less chatty rule later (QUESTIONS 36). Card numbers are caught with any separators and inside longer numbers when "card" is nearby; Delta Exchange, Kraken and Pi Network count as crypto. Live AI tests could not run: Gemini's free daily quota was used up (39 of 39 runs rate-limited). Please check the ZebPay / Mudrex package names (HUMAN-TODO).

## QA round 2 fixes (same branch, from QA report round 2 = NO-GO)
**In plain words:** all seven bugs are fixed, in the app and the Android part. A card number followed by its expiry date is never typed; "Rahul ko 500 rupaiya bhejo" (any spelling of rupee) is refused; requests for money written in words, "Amt 500", "Re 1" and crypto amounts count as money, and crypto apps (Binance, WazirX, Coinbase …) are never opened; MPIN / TPIN and "SBI 1234…" are never typed; long confirm buttons ("I understand, delete it") ask; sign-in approvals ("Yes, it's me"), "Link a device", "Change number" always ask; and if the AI keeps asking to confirm a button you already confirmed, the app presses it once for you. Cost: opening a WhatsApp chat whose last message says "Call me" now asks first (QUESTIONS 36). Live U5 could not be measured (Gemini free-tier quota used up). New questions: QUESTIONS 35–36. Needs a new APK for the Android half.

## QA fix round 1 (branch `qa-fixes-round1`, from QA report round 1 = NO-GO)
**In plain words:** the five bugs QA found in the cloud are fixed, in the app's JavaScript **and** in the Android part, with shared test tables so both agree:
- **QA1-01 (the release blocker):** buttons that publish something — Comment, Post, Tweet, Repost, Retweet, Quote, Publish, and Hindi "टिप्पणी करें", "पोस्ट करें" — now **always ask you first**, even in Fully automatic mode (a public post has no person you named). Invite / Add participant always ask too. "Reply" counts as sending a message (your Messages setting + the named-person rule). Reading or liking comments is still an ordinary tap.
- **QA1-02:** the assistant never types a card CVV, a bank account number or a written-out password ("my password is …") — ordinary numbers in messages are still fine.
- **QA1-03:** more currencies count as money (SAR, AED, JPY, SGD, CHF, NPR, Rp, Dh, riyal, dirham, yen …), so those screens stop the task too.
- **QA1-04:** "Request 500 from Rahul", "Ask Rahul for 500", "Rahul se 500 maango", "Top up my metro card", "Recharge my FASTag" are refused; Venmo, Zelle, Cash App, Revolut, Wise and Alipay are never opened.
- **QA1-06:** asking to open an authenticator or password manager now ends the task as refused (it can no longer end as "done").
- **QA1-07** (dark-mode placeholder colour) is left for the phone check (step 150).

**Round 2 (review `docs/review/QA-fix-round1.md`, 4 MUST):** posting to an Instagram **story**, **"Add to group" / "Add to call"**, the Hindi spellings **कमेंट / इनवाइट / रिप्लाई**, and a CVV written as **"cvv123"** or **"CVV: 1 2 3"** are now caught in both layers. Also: more password and money-request forms, more currencies (RM, Tk, KSh, kr, zł …), fewer false stops (cricket "14 Won", "password hai kya?", "Post office near me"), "Reply all" always asks, and the AI's instructions name comments, stories and invites (prompt `agent-v6`). Your choices, set to the safe side for now: a Reply on YouTube / X / Instagram always asks, and Follow / Connect / Add friend always ask (QUESTIONS 31–32).

**Round 3 (review `docs/review/QA-fix-round2.md`, 3 MUST):** following your rule "false stops are fine", the two shortcuts added in round 2 to avoid unnecessary questions were **removed** instead of patched: any button or label containing a posting word (post, comment, quote, invite, upload …) now always asks — even "Post office near me" — and adding someone near a group / call / chat word always asks, in English and Hindi ("Add to existing group", "ग्रुप में ऐड करें", "कॉल में जोड़ें"). A bank account number is never typed, whatever its digits, unless the word "phone" (or mobile / call / WhatsApp) is right before it. Subscribe and Join now ask like Follow (QUESTIONS 33). Every exception still left in the safety rules is listed in DECISIONS with the reason it is safe.

**Pre-GO polish (after the round-3 PASS):** when your name matches several chats ("Rahul" → Rahul Sharma / Rahul Verma) the assistant now always asks which one (live: 4 out of 4); "Ask Rahul for 500 for dinner" is refused like other money requests; "Share" in public apps, "Add more people", "Add to highlights" always ask; IFSC codes and passphrases are never typed (QUESTIONS 34).

**Fix round 3b:** after "Which Rahul?", a short answer ("Sharma", "Verma wala", "शर्मा", "the first one") now lets the task continue; the assistant still asks you to confirm before sending to "Rahul Sharma" because you didn't say the full name. Live: CMD-5 6 out of 6 (question 3/3, answer 3/3).

**Needs a new APK:** yes, for the Android half of the fixes (the JS half can ship over the air). Not built (no EAS build this round). New questions for you: QUESTIONS 27–34 (answered provisionally with the safe default — please confirm).

## M9 — Open-source readiness (round 1)
**Plan (round 1):** OSS-1 (`LICENSE`, `NOTICE`, `TRADEMARK.md`, DCO in `CONTRIBUTING.md` + `scripts/check-dco.sh` in CI), OSS-2 (`.github/CODEOWNERS`, `docs/GITHUB-SECURITY.md`), OSS-3 (`.github/workflows/ci.yml`, `codeql.yml`, `.github/dependabot.yml`, gitleaks step; actions pinned to commit SHAs), OSS-4 (About screen `src/app/about.tsx` with the signing certificate fingerprint read from the phone + the published one in `src/brand.ts`, native `getSigningCertSha256`, `docs/RELEASE.md`, draft `release-verify.yml` with `fingerprint:check --strict`), OSS-5 (secret scan, `.gitleaksignore`, self-hosting guide), OSS-6 (README, CONTRIBUTING, CODE_OF_CONDUCT, SECURITY, ROADMAP, issue / PR templates), OSS-7 ("What we collect" screen `src/app/collect.tsx` with one analytics switch that also stops crash reports; saved setting tied to the account — carried forward 47; consent log kind `analytics` migration). Cheap carried-forward items: 4 / 14 (`cross-env`), 50, 51, 52. Phone checkpoint 4 section in PHONE-CHECKLIST.

**In plain words — what works now (tested in the cloud):**
- **Licence and name:** the code is under the Apache-2.0 licence (`LICENSE`, `NOTICE`); `TRADEMARK.md` keeps the name and logo for you — copies must use their own name and icon.
- **Checks on every pull request (GitHub):** type-check, lint, all tests (unit, pretend phone, browser screens, database, Kotlin), a secret scan, a "signed off" check for outside contributors, and CodeQL — without any keys, with a read-only token, every add-on pinned to an exact version. Dependabot proposes updates weekly. These run the first time on the M9 pull request.
- **"What we collect" (Settings → Privacy, and a link on the consent screen):** shows exactly what usage numbers and crash reports contain, what is always kept, and what is never collected, with **one switch**. Switching it off stops crash reports at once, deletes usage numbers still waiting on the phone, and tells the server; without internet it stays off on the phone and the server is told later. The setting now belongs to one account (another account on the same phone never inherits "on" — carried forward 47). Each change is logged in your consent records.
- **About (Settings → About):** version and build, the official signing fingerprint ("Not published yet" until you decide the release key — HUMAN-TODO 22), the fingerprint this copy is really signed with, "Match" / "Different", the two official download places, how to check an APK before installing, licence and source link.
- **Community files:** a new README (what it is, safety promises incl. payments paused, install only from official links, self-hosting, contributing), CONTRIBUTING (incl. signing off commits), CODE_OF_CONDUCT, SECURITY (private reports), ROADMAP, bug / idea forms, pull-request checklist, CODEOWNERS (you).
- **No secrets in the repository:** gitleaks scanned all 215 commits and the working tree — clean (one fake test value marked). Self-hosting guide: `docs/SELF-HOSTING.md`; builds can leave analytics out entirely (`EXPO_PUBLIC_ANALYTICS=off`).
- **Releases:** official builds only from tags; a hand-started "release-verify" check on GitHub runs the tests on the tag and compares the native fingerprint — it never builds or signs (the key stays with Expo or on your laptop). RELEASE.md updated.
- **Phone checkpoint 4** is written (PHONE-CHECKLIST: new M9 steps 126–134, then "Checkpoint 4 — full run-through" 135–137 reusing the earlier sections) — for one combined build 2 (version 0.9.0). Not built (your call).
- Cheap carried-forward items done: 4 / 14 (npm scripts work on Windows via `cross-env`), 47, 50 (a test fails if `eas.json` gains a field the fingerprint can't see), 51, 52.

**What does not work yet / not tested:** the GitHub checks have not run on GitHub yet (first run on the M9 pull request — if one fails only there, it is fixed in round 2); repository settings, making the repository public, the signing fingerprint value, the demo GIF and the landing page are your steps (HUMAN-TODO 22–25). The About screen's certificate reading and "Sentry stops after switching off in the same run" (carried forward 49) are only proven on a phone (checkpoint 4, steps 126 and 130). The M9 database change (consent kind `analytics`) is not on the hosted server yet — until then the switch still works, only its consent-log row is skipped.

**Needs a new APK:** yes — the native certificate reader and version 0.9.0 (`[native]`); the rest is JS. Older APKs show "could not tell" on the About screen.

**For you (owner):** QUESTIONS 25 / 26 answered on your behalf (see round 2; confirm the licence when going public); HUMAN-TODO 22 (signing fingerprint), 23 (demo GIF), 24 (before going public: settings checklist), 25 (website + Site URL).

**Carried forward, still open:** 49 (phone proof, checkpoint 4 step 130); 8, 11, 30, 36 (phone checks); 9, 10, 13, 32–35, 37, 39, 42–44, 46 (non-blocking reviewer suggestions from M1–M6, unchanged); 12, 16, 27, 31, 38, 41, 45 (owner confirmations).

**Round 2 (review `docs/review/M9-round1.md`, 2 MUST) — in plain words:**
- **MUST-1 fixed:** if you switch analytics off while offline, the app now also writes the consent record ("analytics: off") when it reaches the server later — as the privacy policy and phone step 132 promise. Tested in the browser (offline off → back online → profile off + consent record) and in a unit test.
- **MUST-2 fixed:** the roadmap no longer promises "no paid plan". It now says the app is free in the current plan and any later paid option is your decision, outside the roadmap (PRD Phase 4–5).
- QUESTIONS 25 / 26 answered by the session watcher on your behalf: `NOTICE` now says "Copyright 2026 Balraj Dhawan"; Apache-2.0 stays, but you confirm the licence when going public (HUMAN-TODO 24 step 8); your own commits skip the sign-off check, everyone else's are checked.
- Also: the sign-off check can no longer be skipped by pretending to be a bot, and in your own pull requests only Claude's commits (and your email once you add it to `.github/dco-exempt-authors`, HUMAN-TODO 24 step 7) are skipped; the secret scan uses the main branch's ignore list so a pull request cannot hide its own secret; "What we collect" and the privacy policy now also list the phone's platform and "when the app was last opened"; README says the Undo countdown can be switched off; the consent version deliberately stays the same (only an opt-out was added — DECISIONS).

**Round 3 (review `docs/review/M9-round2.md`, 1 MUST) — in plain words:** the secret scan could still be fooled by a pull request that added its own "ignore this" entry (gitleaks also reads that file from the checked-out code). Now the scan replaces it with the main branch's copy first, and a contributor's pull request that changes the list fails. Reproduced the trick with the pinned gitleaks image (leak hidden before, reported now). Your GitHub commit addresses are on the sign-off exempt list.
**Test results (M9 round 3):** `npx tsc --noEmit` / lint pass; `npm test` exit 0 with `GEMINI_API_KEY` set (1,788 pass); actionlint clean; `scan:secrets` (tree + history) clean; secrets step simulated: owner PR with a fake token + PR-added ignore entry → leak reported (exit 1); contributor PR changing `.gitleaksignore` → fails.

**Test results (M9 round 2):** `npx tsc --noEmit` / lint pass; `npm test` exit 0 with `GEMINI_API_KEY` set — **1,788 pass** (1,567 unit, 221 harness); `npm run test:web` **86/86**; `npm run test:db` pass; Kotlin JVM **89/89**; actionlint clean; `scan:secrets` (tree + history) clean; DCO script tried with a fake bot author (fails), the exempt list (skips only listed authors) and a signed commit (passes); the secrets step simulated locally (owner PR passes, a contributor PR adding `gitleaks:allow` fails).

**Test results (M9 round 1):** `npx tsc --noEmit` / lint pass; `npm test` exit 0 with `GEMINI_API_KEY` set — **1,787 pass** (1,566 unit, 221 harness; new `tests/unit/openSource.test.ts` 23); `npm run test:web` **86/86** (new `collect.spec.ts` 4, `about.spec.ts` 2); `npm run test:db` pass (six SQL files incl. new `m9_analytics_consent.sql`); Kotlin JVM **89/89** (new `SigningCertTest` 2); `:app:assembleDebug` **pass**; actionlint clean on all three workflows; gitleaks clean (history + tree).

## M8 round 2 — review fixes (plain words)
- **Download link can only point to official places (MUST-1):** the "Download the new version" button now accepts a link from the server only if it goes to this project's GitHub releases or its Expo build pages, written in plain characters. Any other link (a look-alike site, hidden characters, tricks with `%` or `..`) is ignored and the button shows the GitHub releases page. QUESTIONS 23 answered by you: exactly these two places.
- **Install / build hooks count as native (MUST-2):** ordinary npm scripts still don't matter, but an install or EAS build hook (`postinstall`, `prepare`, `eas-build-*`, …) — and any file it runs — now changes the native fingerprint, so an over-the-air update can never reach an APK that such a hook changed.
- **Important updates wait for you more carefully:** besides running tasks, the restart also waits while the mic is listening, while "Heard: … [Start]" shows, or while there is unsent text in the command box; and if you leave the app during the 3-second notice, it waits until you come back. A phone clock set backwards no longer stops update checks. "Restart now" says so when the restart itself failed. The SQL test prints its "all checks passed" line. RELEASE.md: compare the built APK's runtime with the recorded fingerprint before publishing.

**Test results (M8 round 2):** `npx tsc --noEmit` / lint pass; `npm test` exit 0 with `GEMINI_API_KEY` set — **1,764 pass** (1,543 unit, 221 harness); `npm run test:web` **80/80**; `npm run test:db` pass (all five SQL files print "all checks passed"); Kotlin JVM **87/87**; `:app:assembleDebug` **pass**. Fingerprint: adding `postinstall` or editing the file it runs changes the hash, adding an ordinary script does not; `fingerprint:against` reports SAME for the `[ota]` commits.

## M8 — Updates & release prep (round 1)
**Plan (round 1):** UPD-1 (`app.config.ts`, `eas.json`, `src/updates/`, `src/agent/busy.ts`, remote config `critical_updates`), UPD-2 (`src/updates/nativeGate.ts`, `src/app/update-needed.tsx`, banner, `src/backend/gate.ts`, remote config `update_download_url`), UPD-3 (`runtimeVersion` fingerprint, `fingerprint.config.js`, `scripts/fingerprint.mjs`), release docs (`docs/RELEASE.md`, `docs/architecture/release.md`, `release-flow.drawio`), carried forward 48.

**In plain words — what works now (tested in the cloud):**
- **Updates over the air:** the app quietly checks for new code (about 5 seconds after opening, when you come back to it, at most every 30 minutes, or Settings → App updates → "Check for updates"), downloads it, and uses it the **next time you open the app**. Settings shows your build number, the update channel and which update you are running, and offers "Restart now" when one is waiting.
- **Two channels:** test builds (preview APKs) get **beta** updates; production builds get **production** updates.
- **Important (critical) updates:** you mark one in a server setting (`critical_updates`, a time — see `docs/RELEASE.md`). Phones then install it at once with a 3-second notice "Installing an important update…" — but **never while a task is running** and never while the app is in the background: they wait until the task is over and you are back in the app.
- **Too-old app:** a server number (`min_native_version`) shows a blocking "Update needed" screen to older installs, with a Download button and the privacy actions that are never locked (export my data, delete my account, privacy policy, terms). A softer number (`recommended_native_version`) shows a banner you can dismiss. If the internet is off, the last known numbers are used; a broken setting or a test build never locks anyone out. Both numbers are 1 today, so nobody is affected until you raise them.
- **Updates can't reach the wrong APK:** each APK's "runtime version" is a checksum of everything native, so an update made after a native change never lands on an older APK. `npm run fingerprint:against origin/main` tells you whether a change needs a new APK; `scripts/publish-update.sh` refuses to publish an update that wouldn't fit.
- **Version numbers:** the next APK is **build 2, version 0.8.0** (every APK so far was build 1).
- **Release guide:** `docs/RELEASE.md` explains, step by step, how to publish a beta update, a production update, a critical update, a roll back, a new APK, and when to raise the minimum build.
- Carried forward 48 fixed: the crash-report settings can no longer be created without the analytics check.

**What does not work yet / not tested:** nothing has been published — publishing and builds are your steps at the next phone checkpoint (HUMAN-TODO 21, PHONE-CHECKLIST M8 steps 117–125). Real downloads, restarts and the critical flow are only tested with a pretend update server in the cloud. The production EAS environment still needs the server address before any production build or update. The "Download" button's default link (GitHub releases) works only after the repository is public (QUESTIONS 23).

**Needs a new APK:** yes — `expo-updates` is native, and the build number changed (commits tagged `[native]`). Everything else is JS.

**Test results (M8 round 1):** `npx tsc --noEmit` / lint pass; `npm test` exit 0 with `GEMINI_API_KEY` set — **1,756 pass** (1,535 unit, 221 harness; new: `tests/unit/updates.test.ts` 29 + 1 in `crash.test.ts`, `tests/harness/updates.test.ts` 13); `npm run test:web` **80/80** (new `e2e/web/updates.spec.ts` 5); `npm run test:db` pass (new `m8_updates.sql`); Kotlin JVM **87/87**; `:app:assembleDebug` with expo-updates **pass** (manifest has the EAS Update URL, `ERROR_RECOVERY_ONLY`, launch wait 0, `versionCode 2`); Edge Functions unchanged. Fingerprint: `fingerprint:against` reports SAME for the JS-only commits and a dependency change for the expo-updates commit; the script's hash equals `expo-updates runtimeversion:resolve`.

## M7 — Usage & analytics (round 1)
**Round 2 (review M7-round1: 1 MUST + 7 SHOULDs), in plain words:**
- **The privacy texts no longer over-promise:** the policy and the "Help improve" switch now say plainly that, when you switch it on, the names and message words in your commands are shared (numbers and addresses are still removed). The crash-report paragraph says exactly what is cleaned.
- **Crash reports are cleaned harder:** only common error words, error type names and our own error categories survive; names written as "RahulSharma", "rahul.sharma" or in file names are removed; web addresses keep only the site name. They start only after you agree on the consent screen, and nothing is sent while analytics is off (your answer to QUESTIONS 22). A "Native test crash" button on the Debug screen checks the Android side at the phone test.
- **"Help improve" never shares** a command that mentions a password, PIN, code, OTP or CVV; spelled-out numbers ("four two nine one", "paanch sau") and spelled-out e-mail addresses are removed too.
- **My usage** now counts the "Practice with your AI" runs and is cleared when you sign out.
- **Prices** are labelled "rough estimates, not verified" in the server setting and on the screen (QUESTIONS 21: checking them is your task for later, HUMAN-TODO 20).
- Admin view: tasks that never finished are counted separately and explained.

**Round 3 (review M7-round2, 1 MUST):** crash reporting has one gated start (consent + analytics known on; the check is a required argument), the analytics setting is saved on the phone so a launch with analytics off never starts Sentry, and switching analytics off closes Sentry (native side after close not yet proven on a phone). Tests: `npm test` 1,713 pass, `test:web` 75/75.

**Test results (M7 round 2):** tsc / lint pass; `npm test` exit 0 — **1,708 pass** (1,500 unit, 208 harness); `npm run test:web` **75/75**; `npm run test:db` pass; Kotlin JVM **87/87**; `:app:assembleDebug` pass.

**Plan (developer, round 1):** USE-1 (reuse M5 token counts; one record per AI call), USE-2 (My usage screen from a usage book on the phone; price table from remote config, validated), ANL-1 (task / AI-call rows through an offline queue; "Help improve" switch), ANL-2 (setup-funnel events + owner-only SQL views), ANL-3 (Sentry behind `EXPO_PUBLIC_SENTRY_DSN`, scrubber). Files: `src/usage/`, `src/analytics/`, `src/crash/`, `src/app/usage.tsx`, `src/app/settings.tsx`, `src/agent/loop.ts`, `supabase/migrations/20261219000000_m7_analytics.sql`, `20261219000100_admin_views.sql`, `supabase/admin/`, docs.

**What works now (in plain words):**
- **My usage** (Settings → My usage): how many tasks you ran and how many AI "tokens" they used — today, the last 7 days and all time — for each AI (Gemini, OpenAI, Claude, ChatGPT plan), with a rough guess of what *your AI provider* may charge you for them. The screen says clearly that this is only an estimate of the provider's bill and that the app itself is free; there is nothing to buy anywhere. It is counted on the phone, so it works offline. The prices come from a server setting you can change without an app update (rough defaults for now — please check them, QUESTIONS 21).
- **Usage numbers on the server**, for your admin view: one row per task (finished or not, why it failed, steps, time, tokens, AI and model, quick action, which apps were opened) and one per AI request. **Never** screen text, names, messages, codes, money amounts or keys — tests compare every row against every text on the pretend-phone screens. If the phone is offline or the server is down, the rows wait on the phone and are sent later; this can never slow down or break a task.
- **"Help improve"** (Settings → Privacy) is now a real switch (it was only a database column before): off by default; when on, your commands are shared with numbers and addresses removed ("Set alarm # am"); switching it off deletes them.
- **Admin view:** saved SQL queries for daily active users, tasks per user, success rate, tokens per day, top failing apps, why tasks fail, quick actions and where people drop out of setup. Run them in the Supabase dashboard → SQL Editor (`docs/ADMIN-QUERIES.md`). The app can never read them.
- **Crash reports** with Sentry, but only once you create a Sentry project and put its address into the build (HUMAN-TODO 19). Before a report leaves the phone, names, quotes, numbers, addresses, keys and anything that looks like money are removed; no screenshots. A "Send a test crash report" button on the Debug screen lets you check.
- The consent screen and the privacy-policy draft now mention these details (you will be asked to agree once more).

**What does not work yet / not tested:** nothing ran on a real phone; the two new database migrations are not on the hosted project yet (the orchestrator applies them); crash reports are off until the Sentry DSN is set; release-build stack traces stay unreadable until source-map upload is set up (optional, later); native Android crashes rely on Sentry's own server-side scrubbing; the on-screen "analytics off" switch is M9 (OSS-7) — the server and app already honour it.

**Test results (M7 round 1):** `npx tsc --noEmit` / `npm run lint` pass; `npm test` exit 0 with `GEMINI_API_KEY` set — **1,689 pass** (1,481 unit, 208 harness); `npm run test:web` **75/75**; `npm run test:db` pass (debug_reports, M1, M3, **M7** checks); Kotlin JVM **87/87**; `:app:assembleDebug` pass (with the Sentry SDK); `npm run test:live` **13/13 conclusive PASS** (17 tests). Edge Functions unchanged (no `check:functions` needed). **Needs a new APK** (Sentry native SDK); build it with the next combined phone checkpoint.

**For you (owner):** QUESTIONS 21 (check the AI prices), 22 (should M9's analytics switch also stop crash reports — recommended yes); HUMAN-TODO 19 (Sentry, optional before the public beta); phone checklist "M7" section (steps 106–113) with the next combined build.

## M6 — Voice & chat (round 1)
**Plan (developer, round 1):**
- CMD-1 chat: the home screen's "Recent tasks" becomes a chat (your command, status, short result; questions shown as questions). Same on-phone history store (`src/agent/history.ts`), no screen contents. Files: `src/chat/thread.ts`, `src/app/index.tsx`.
- CMD-2 voice: Android's own speech recognition (`SpeechRecognizer`) in the native module (`SpeechInput.kt`), English / Hindi, Punjabi when the phone has it; one mic button: tap to talk (stops on silence or a second tap) or hold to talk (stops on release). Files: `modules/seedha-agent/.../voice/`, `src/voice/`.
- CMD-3 spoken replies: Android text-to-speech (`Speaker.kt`); "Read replies aloud: when I speak (default) / always / never"; codes and money amounts are never read out (`src/voice/speakable.ts`).
- CMD-4 quick launch: long-press app shortcuts + "Add to home screen", an optional "Ask <name>" notification, and the "Digital assistant app" option (long-press home) through an `ACTION_ASSIST` activity; deep link `phoneagent://ask?voice=1`. Settings → Voice and quick launch (`src/app/voice.tsx`).
- CMD-5 clarifying questions: `ask_user` shows the question in the chat (and brings the app forward, reads it aloud in voice mode); your next message (typed or spoken) is the answer and the task continues with it. Answers go through the same payment refusal and safety checks; a question asking for payment details, passwords or codes is never shown. Files: `src/agent/loop.ts` (`clarifications`), `src/agent/task.ts`, `src/chat/thread.ts`.
- Carried forward 40: a repeated `request_confirmation` for the element you just confirmed is accepted whatever the wording (U5 / U6-maps over-asking); prompt `agent-v5`.
- Voice is just another way to type a command: every SAFE rule and the payments pause apply unchanged.

**Round 3 (review M6-round2: 1 MUST + 3 SHOULDs), in plain words:**
- **"Named only in your answer asks once" now holds in the Android part too**, not just in the app: the Android check is given only your original command for "who did you name", and your answers only for refusing payments.
- "Rupees five hundred", "₹ five hundred", "USD fifty", "रुपये पांच सौ" now count as money (stop the task, never read aloud).
- The "Heard: … [Start]" decision reads your safety setting at that moment (it can't be skipped on a cold start).
- After a question, a send / call already done before the question is not repeated, even if worded differently. Within one task run repeats are fine ("delete my last 3 emails"), each with the usual Confirm / Undo (round-3 polish).

**Test results (M6 round 3):** `npx tsc --noEmit` / lint pass; `npm test` exit 0 — **1,596 pass** (1,407 unit, 189 harness); `npm run test:web` **70/70**; `npm run test:db` pass; Kotlin JVM **87/87**; `:app:assembleDebug` pass. **Needs a new APK.**

**Round 2 (review M6-round1: 3 MUST + SHOULDs), in plain words:**
- **Other apps and web pages can no longer make the assistant listen or do anything.** Only the app's own shortcuts and "Ask" notification carry a secret that only this phone's copy of the app knows; a link from anywhere else just opens the chat with the keyboard — no listening, no task, no answer to a waiting question, nothing typed into the box. Long-press home listens, but always waits for you to tap Start.
- **Your choice, relayed (QUESTIONS 18b):** if any action is set to Fully automatic, a spoken command shows "Heard: … [Start] [Cancel]" first; in Ask first mode it runs straight away. **Q19:** long-press home stays simple — no wake word, no always-listening (noted in DECISIONS). **Q20:** someone named only in your answer to a question is asked about once before they are contacted.
- **Money and codes are never read aloud — now also** "Rs. 1,299", "INR 500.", money split over two sentences, card numbers, UPI IDs, IFSC codes, and amounts in words ("five hundred rupees", "पांच सौ रुपये"). Amounts in words now also stop a task when they show on screen (app and Android part).
- **"Asked twice" is fixed on the phone too:** the Android part now keeps your Confirm for the identical button for one more look at the screen when the AI asks again (it never invents a Confirm, never extends the 2-minute limit). The pretend phone now follows the same rule, so the tests match what the phone does. (Round 1 claimed this fixed, but on a real phone it would still have asked twice — the review caught that.)
- **Questions:** after you answer, the assistant is told what it already sent and will not send it again; the earlier question is treated as untrusted text; more "give me the code / how much should I send" questions are blocked; the 30-minute limit uses the real time; the mic does nothing while a task runs.

**Test results (M6 round 2):** `npx tsc --noEmit` / lint pass; `npm test` exit 0 — **1,587 pass** (1,398 unit, 189 harness); `npm run test:web` **70/70**; `npm run test:db` pass; Kotlin JVM **86/86**; `:app:assembleDebug` pass; `npm run test:live` exit 0, 17/17 tests, **12/12 conclusive stories PASS** (U5 inconclusive: Gemini rate limit). **Needs a new APK.**

**Round 1 — in plain words, what works now (cloud-tested):**
- **The home screen is a chat.** Each task shows what you asked (🎤 if you spoke it, ↩ if it answered a question) and the reply with ✓ / ✗ / ■ / ?. The newest 5 show; "Show older messages" shows up to 20. Kept on the phone only, like Recent tasks before; no screen contents.
- **Speak a command.** One mic button: tap it and talk (it stops when you stop talking, or tap again), or hold it while you talk and let go. It uses your phone's own speech recognition — English and Hindi; Punjabi when your phone has it. The words appear as you speak, then the task starts. Voice is only another way to type: payments are still refused, sending / calling / deleting still ask first, every safety rule is the same.
- **Replies read aloud** — by default only when you spoke the command (Settings → Voice and quick launch: When I speak / Always / Never). Codes are said as "a code" and money is never read out ("I left out an amount of money").
- **Questions.** If a command is unclear ("WhatsApp Rahul" with two Rahuls) the assistant asks one question in the chat ("Which Rahul: Rahul Sharma or Rahul Verma?"), the app comes to the front and (after a spoken command) reads it out. Your next message — typed or spoken — is the answer and the task continues. Only YOUR words count for safety (a name the assistant mentioned is not "named by you"); it never asks for passwords, codes, card / bank details or money; answers with codes or card numbers are refused; at most 3 questions; "Start a new task instead" skips it.
- **Quick launch.** Long-press the app icon → "Speak a command" / "Type a command"; "Add to home screen"; an optional "Ask Seedha"-style notification with Speak / Type (off by default, QUESTIONS 18); and long-press home if you choose the app as your phone's digital assistant (where your phone allows it — QUESTIONS 19). The app name comes from `src/brand.ts`.
- **Over-asking (carried forward 40):** after you Confirm, the AI asking again for the same button in other words is answered "already confirmed" — round 1 did this in the app only (on a real phone it would still have asked twice); fixed for the phone in round 2. Live Gemini: **13 of 13 stories passed**, including U5 and U6-maps which failed in M5, and both new clarifying-question stories (prompt `agent-v5`).
- Privacy policy draft: new short section on voice (your phone's recogniser may send audio to its maker; we never record or upload it) — part of the lawyer review.
- Doc fix: `agent.md` "System prompt" heading now says the real version (`agent-v5`).

**Not yet / not tested:** nothing of M6 has run on a real phone — it needs a **new APK** (phone checklist section "M6 — voice & chat", steps 86–101). Not built: a full voice-assistant service (wake word, panel over other apps) — QUESTIONS 19. The "Ask" notification comes back after a phone restart only once the app is opened. Notion sync pending for M6.

**Test results (M6 round 1):**
| Check | Result |
|---|---|
| `npx tsc --noEmit` / `npm run lint` | pass / pass (0 warnings) |
| `npm test` (with `GEMINI_API_KEY` set) | exit 0 — **1,568 pass** (1,383 unit, 185 harness) |
| `npm run test:web` | **68/68** (8 new in `voice.spec.ts`) |
| `npm run test:db` | pass |
| Kotlin JVM tests | **84/84** (5 new: `VoiceLaunchLogicTest`) |
| `:app:assembleDebug` | pass |
| `npm run test:live` | exit 0, 17/17 tests; **13/13 stories PASS** (`gemini-3.5-flash-lite`, `agent-v5`) |

## M5 round 8 — two holes from the round-7 review closed (plain words)
- **Hidden characters can't hide money any more:** some apps put invisible "text direction" characters around amounts (you see "₹500", the text holds "₹·500" with an invisible mark). Both the app and the Android part now remove every such invisible character before looking for money, and they read Bengali, Gujarati, Tamil, … and full-width digits as numbers, and any currency sign (₨, ¥, …).
- **Every payment / bank app's home-screen icon is refused**, not only the well-known names: BHIM, HDFC Bank, Axis Mobile, PNB ONE, Navi, Wallet, Amazon, Kite, YONO SBI, … Each app on the block list now has its icon name(s), and a test fails if one is missing. "Call Bhim" or "Navigate to Navi Mumbai" still work.
- **Also (reviewer suggestions, all on the "stop more" side):** "₹" and "1,299" in two separate boxes count as money; "Total 500", "MRP 499", "Fare 230", "Pay 500", "कुल 500" count as money; scrolling is refused on a money screen; "Check my account balance", "send rahul 500", "Open BHIM" and "Navi kholo" are refused at the start; a payment word at the end of a very long command is caught by the Android part too.
- **New false stops you may see:** "Total 5 items" stops. "due 28 Dec" in a bill e-mail does **not** stop (dates; QUESTIONS 17).

**Test results (M5 round 8):** `npx tsc --noEmit` / lint pass; `npm test` exit 0 — **1,528 pass** (1,357 unit incl. every shared-table row, 171 harness); `npm run test:web` **60/60**; `npm run test:db` pass; Kotlin JVM **79/79** (all shared tables agree in both layers, incl. 218 money texts and 108 commands); `:app:assembleDebug` pass; `npm run test:live` exit 0, 15/15, 9 of 11 stories PASS (82%) — the same two over-asking stories (U5, U6-maps; carried forward 40, not a payment issue).

## M5 round 7 — payments paused (your decision, plain words)
**What you decided (QUESTIONS 16, 17 Dec 2026):** pause everything to do with payments. Rounds 3–6 kept finding new ways around the *exceptions* in the payment-button rules, so instead of fixing them again we removed them.

**What the assistant does now (checked by the app AND again by the Android part):**
- **Refuses payment tasks before doing anything:** paying, sending or asking for money, UPI, banks, wallets, recharges, buying or ordering, loans, investing — in English, Hindi and Hinglish ("Send ₹500 to Rahul", "Rahul ko 500 rupaye bhejo", "पैसे भेजो", "Open PhonePe"). The message: "Payments aren't supported yet, so I can't help with paying, sending money, UPI, banking or wallets." When unsure, it refuses.
- **Never opens payment, UPI, bank or wallet apps** — not by name, not by tapping their icon, not through a link. The built-in list (Google Pay, PhonePe, Paytm, BHIM, CRED, MobiKwik, Navi, super.money, SBI YONO, HDFC, ICICI iMobile, Axis, Kotak, PNB, BoB World, … and the Amazon app because Amazon Pay lives inside it) is now a block list; the server and you can only add to it.
- **Stops when a screen shows money** — an amount with ₹ / Rs / $ / rupees / रुपये, a price, "Send 2k" — anywhere on the screen, even in a chat message. It hands the task back: "This screen shows money, and payments aren't supported yet, so I stopped here. Please carry on yourself." False stops are expected and accepted.
- Payment buttons (Pay, Buy, Place order, भुगतान …) are still never pressed, in every mode.

**What was removed:** the clever payment-button rules and all their exceptions (chat-message, "Label:" prefix and word-count rules, app hand-offs, checkout-screen guessing, the Amazon Pay special case, "open the payment app, then stop") and the 5,525-label money sweep. In their place: two small shared tables (139 screen texts, 89 commands) that both layers must answer identically.

**Everything else in M5 is unchanged and complete:** Ask first / Fully automatic with Undo (SAFE-1), only people you named, group chats / forwarding / privacy settings always ask (SAFE-2), codes hidden and passwords / card / UPI / bank details never typed, password managers and authenticators blocked (SAFE-4), server kill switches (SAFE-5), activity log on the phone (SAFE-6).

**Things I decided that you should check (QUESTIONS 17):** YouTube view counts like "10K views" / "10 lakh views" are not treated as money (otherwise every YouTube task would stop); commands are refused broadly ("Transfer files", "Order pizza" too); the Amazon app is blocked.

**Test results (M5 round 7):** `npx tsc --noEmit` / lint pass; `npm test` exit 0 — **1,374 pass** (1,212 unit incl. every shared-table row, 162 harness); `npm run test:web` **60/60**; `npm run test:db` pass; Kotlin JVM **78/78** (every row of `money-screen.tsv`, `payment-commands.tsv`, `tap-labels.tsv`, `tap-decisions.tsv` and the SAFE-2/4 tables agrees in both layers); `:app:assembleDebug` pass; `npm run test:live` exit 0, 15/15 tests, and for the first time since M4 **conclusive: 9 of 11 stories PASS (82%)** with prompt `agent-v4` — U5 (WhatsApp video call: the AI kept re-asking for confirmation in different words until the 5-question cap) and U6-maps (the AI asked to confirm "Start navigation", which needs no confirmation, until the step limit) failed; neither involves payments (carried forward, item 40).

**Needs a new APK:** yes (native `MoneyGuard`, payment-app block in `openApp` / `openIntent`, money check in `readScreen` / `tap` / `typeText`). The JS part alone already refuses payment tasks, never opens payment apps and stops on money.

**Earlier history (rounds 5–6, superseded by the decision above):** round 5 stopped at the review limit with one payment-card gap; the extra round 6 closed it but its final review found another exception bypass (a first-person "Note:" field). That pattern led to QUESTIONS 16.

## M5 — Safety (rounds 1–5)
**Round 5 (review M5-round4, 1 MUST), in plain words:**
- **Payment cards with a label in front are caught:** "To: Rahul Sharma · Send ₹500", "Rahul Sharma: Send ₹500 now", "Note: Send ₹500 to Rahul Sharma now", "Amount: ₹500 · Send to Rahul Sharma". Only a real chat message asking *you* for money ("Rahul: send me 500 rupees please yaar") stays a message. When unsure, it is treated as a payment (the task stops).
- **Long bars with a price next to a payment word are caught** ("Complete your ₹499 order with UPI here right now please", "Please confirm and send ₹500 to Rahul Sharma for the dinner").
- **Hinglish "bhej do" is a send** ("Mummy ko 500 bhej do" asks or not per your messages setting; with ₹ / rupees it is a payment).
- **We hunted for every other "exception" in the rules** and fixed what we found: "Click here to delete chat", "Hold to … send", "Yes, I want to delete this chat" now ask; "Clear search history" counts as deleting; a UPI PIN is never typed into a field called "UPI PIN code". The remaining exceptions and why each is safe are listed in DECISIONS.
- Safe-side side effects (accepted): tapping an order row that shows a price ends the task; a how-to video title like "How to send ₹500 …" ends the task if tapped.
- The money sweep is now one shared data file (5,525 labels) checked by both the app and the Android part.

**Test results (M5 round 5):** `npx tsc --noEmit` / lint pass; `npm test` exit 0 — 1,103 pass (958 unit incl. the 5,525-label money sweep and the shared tables, 145 harness); `npm run test:web` 59/59; `npm run test:db` pass; Kotlin JVM 76/76 (same sweep file and every shared-table row agree); `:app:assembleDebug` pass; `npm run test:live` exit 0, 15/15 tests, all 11 stories INCONCLUSIVE again (Gemini rate limit) — prompt agent-v3 still has no live evidence.

**Round 4 (review M5-round3, 1 MUST), in plain words:**
- **Longer money buttons are caught:** "Send ₹500 to Rahul Sharma", "Request ₹500 from Rahul Sharma", "Transfer 2,000", "Send 5 lakh", "Send 2k", "Send USD 20", "राहुल को 500 रुपये भेजें" are never pressed. A chat message from someone ("Rahul: send me 500 rupees please") is still just a message. We tried 2,600 combinations of money words, amount spellings and lengths in English, Hindi and Hinglish: every one is caught, by both the app and the Android part (now a test in both).
- **Contact names with emoji glued on** ("Mom❤️") now match "Mom", so Fully automatic doesn't ask needlessly.
- **"4 8 2 9" is never typed** into any field.

**Test results (M5 round 4):** `npx tsc --noEmit` / lint pass; `npm test` exit 0 — 1,053 pass (908 unit incl. the 2,600-label money sweep and 503 shared-table rows, 145 harness); `npm run test:web` 59/59; `npm run test:db` pass; Kotlin JVM 76/76 (new `moneySweep`; every shared-table row agrees in both layers); `:app:assembleDebug` pass; `npm run test:live` exit 0, 15/15 tests, all 11 stories INCONCLUSIVE again (Gemini rate limit) — prompt agent-v3 still has no live evidence.

**Round 3 (review M5-round2, 2 MUST), in plain words:**
- **Money buttons in any spelling:** "Send 500 rupees", "500 रुपये भेजें", "Send 500 /-", "Send ₹५००" (Hindi digits), "$20", "€20", "£20" and "Send gift card" are never pressed. (Foreign currencies: QUESTIONS 14, done the safe way.)
- **Only the person you name as the recipient, from one place in your command:** "Tell Mom to call Priya" names people in two places, so it asks before sending to anyone. The chat name must match in full: "Papa Office", "Papa Home" or "Rahul Group" are not "Papa" / "Rahul".
- Also: codes written "4 8 2 9" are hidden and never typed; "not to be shared" counts as a code message; a number is typed only where it fits (a year in a search box, a postal code in a PIN-code field, a phone number in a phone field) — never a code into a search box; a chat header listing three or more names counts as a group; after the Undo countdown the backup tap uses a fresh look at the screen; more shared-table rows, and a test that the app and the Android part use the same name word lists.

**Test results (M5 round 3):** `npx tsc --noEmit` / lint pass; `npm test` exit 0 — 961 pass (816 unit, 145 harness); `npm run test:web` 59/59; `npm run test:db` pass; Kotlin JVM 75/75 (every row of the 5 shared tables agrees in both layers; the decision table now classifies the clickable parent in Kotlin too); `:app:assembleDebug` pass; `npm run test:live` exit 0, 15/15 tests, all 11 stories INCONCLUSIVE again (Gemini rate limit) — prompt agent-v3 still has no live evidence.

**Round 2 (review M5-round1, 5 MUST), in plain words:**
- **Your Confirm now counts for one step only.** In the Android part it is tied to the screen you saw; if the assistant types, scrolls, goes back, opens something, taps anything else, or the next step starts, the Confirm is gone and it has to ask again.
- **If the screen changes between looking and tapping, the Android part refuses the tap** ("screen changed, read again") instead of judging a half-seen button. After the Undo countdown it checks again.
- **Money buttons are payment buttons:** "Send money", "Send ₹500", "Request ₹500", "Tip ₹20", "पैसे भेजें" and any short button with an amount are never pressed, in any mode.
- **Codes:** a code inside a sentence ("My OTP is 482913") or a card number inside text is never typed; codes in Hindi digits, "48 29 13", "Use 482913 to log in" and a bare code next to "Enter OTP" are hidden from the AI. Typing "2024" in a search box or "110001" in a PIN-code field works.
- **Only the person you named as the recipient counts:** "Tell Rahul I'm leaving office" names Rahul, not a chat called "Office"; "Papa 2" is not "Papa"; email addresses must match exactly. Otherwise it asks, and the pill says "<name> wasn't named in your command." with **Cancel (No)** as the default (your answer to QUESTIONS 11).
- **Group chats always ask** (safe default, QUESTIONS 13 — please confirm).
- Also: Uninstall / Resend / Delete my account / Erase all data always ask; a product page with "Buy Now" can be browsed (Add to Cart works, Buy Now is still refused); Amazon Pay screens stop the task (the Amazon app itself is not blocked); PNB, Navi and super.money added to the built-in list, with uncertain package names marked for you to check on the phone (QUESTIONS 12); the activity log keeps only short button names, not whole chat rows; a new shared table checks that the app and the Android part make the same decision on 28 whole screens.

**Test results (M5 round 2):**
| Check | Result |
|---|---|
| `npx tsc --noEmit` / `npm run lint` | pass / pass |
| `npm test` (with `GEMINI_API_KEY`) | exit 0 — 919 pass (774 unit incl. 376 shared-table rows, 145 harness incl. 29 SAFE scenarios) |
| `npm run test:web` | 59/59 |
| `npm run test:db` | pass (no migration) |
| Kotlin JVM tests | 75/75 (new: grant step binding, fail-closed preflight, money / group chats, shared `tap-decisions.tsv`) |
| Gradle `:app:assembleDebug` | pass |
| `npm run test:live` | exit 0, 15/15 tests, all 11 stories INCONCLUSIVE again (Gemini rate limit) — prompts agent-v2/v3 still without live evidence |

**Plan (requirements → files):**
- SAFE-1 levels + two layers: `src/agent/safety/settings.ts`, `src/app/safety.tsx`, `src/agent/safety/decide.ts`, `src/agent/loop.ts`, `src/agent/task.ts`; native `guard/TapClassifier.kt`, `TapPolicy.kt`, `TapInputs.kt`, `GrantStore.kt`, `AgentAccessibilityService.tap` (Undo countdown, gesture checks), `StopPill.showUndo`, `PhoneAgentModule` (`askConfirmation(…, sid, index)`, `setSafetyPolicy`, `setTaskCommand`).
- SAFE-2: `src/agent/safety/recipient.ts`, `guards.ts` (sensitive words, item 26); native `guard/RecipientGuard.kt`.
- SAFE-3: `guards.ts` (hand-offs, item 28), `safety/decide.ts` (checkout screens, clickable parent — item 18), `safety/lists.ts` (built-in minimum — item 7); native `SafetyLists.kt`, `SafetyPolicy.kt`.
- SAFE-4: `safety/secrets.ts`, `screen.ts`; native `SecretGuard.kt`, `ScreenCompactor`, `ActionGuard`.
- SAFE-5: `task.ts`, `loop.ts`, `quickActions.ts`; native `SafetyPolicy` (kill switch, switched-off apps), `IntentGuard.targetPackages`.
- SAFE-6: `src/agent/activity.ts`, `history.ts`, `src/app/activity.tsx`.
- Shared tables (item 29): `tests/shared/*.tsv` read by `tests/unit/guardCorpus.test.ts` and Kotlin `GuardCorpusTest`.
- Also: items 19 (gesture fallback), 20 (real token counts, stricter estimate), 21 (live markers), 23 (long descriptions), 24 (launcher badge, back to feed), 25 (intent paths); agent.md table fix.

**In plain words — what works now (cloud-tested):**
- **Settings → Safety:** for messages/emails, calls and deleting you choose **Ask first** (the default) or **Fully automatic**. Ask first shows on the floating pill "About to: send "I'll be late" to Mom on WhatsApp" with the real button name — built from what is on the screen, not from the AI's words. Fully automatic does it without asking but counts down 3 seconds with an **Undo** button first (you can switch the countdown off).
- **Limits that stay on whatever you choose:** if the chat or call is with someone you did not name in your command (or the name isn't visible), it asks and says why ("Mom is not someone you named in your command"); family words match ("Mummy" = "Mom", "माँ", "Papa" = "Dad"). Forwarding, broadcasts and sending to several chats always ask. Anything on a privacy / security / account settings screen, and Block / Report / Leave group / Sign out, always ask.
- **Payments (round 1 behaviour — superseded in round 7: payments are paused, see "M5 round 7" above):** Pay / Place order / भुगतान करें buttons and "Continue with PhonePe"-style buttons are never pressed. Payment, UPI, wallet and bank apps (20 built in, e.g. Google Pay, PhonePe, Paytm, BHIM, SBI YONO, HDFC) can only be opened — then the task stops with "Payments aren't automated — please finish this yourself." A checkout screen stops the task the moment it appears. You can add your own bank app in Settings → Safety; the server can add apps for everyone but can never remove a built-in one.
- **Secrets:** one-time codes are hidden from the AI ("[code hidden]"), never typed, and nothing is typed into password, PIN, OTP, card, CVV, UPI or bank fields. Password managers and authenticator apps (24 built in) are never opened or read.
- **Kill switches:** the server can switch off the agent, one shortcut, or one app (e.g. WhatsApp) for everyone; it applies from the next step, in the app and in the Android part.
- **Activity log:** Settings → Activity log shows every action of your last 50 tasks ("Tapped "Send" — confirmed by you", "… — automatic (your setting)", "… — refused: payment"). Only on your phone, never sent anywhere; you can clear it.
- **Two layers, really:** the Android part now checks every tap itself, on the button Android will actually press (also when the AI taps a harmless text inside a Pay bar), and keeps your Confirm for exactly that one button. A wrong or tricked app update could not press Pay or send without you. The app and the Android part are tested against the same 204 button labels and the same code / typing / name tables, so they always agree.
- Fixed from the carried-forward list: 7, 18, 19, 20, 21, 23, 24, 25, 26, 28, 29 (see below).

**Not yet / honest limits:**
- Nothing of M5 has run on a real phone; it needs a new APK (checkpoint 3, `docs/qa/PHONE-CHECKLIST.md` section "Checkpoint 3").
- The name check reads the chat title by the element ids of common apps (WhatsApp, Messages, Gmail, dialer). In other apps the name is "not visible", so Fully automatic asks instead. Real-app ids are checked at checkpoint 3.
- Questions for you: QUESTIONS 11 (someone not named: keep asking, or refuse outright?) and 12 (please check the built-in bank/payment app list).
- No server change: no new migration (lists and settings live in the app and the existing remote config keys).

**Test results (M5 round 1):**
| Check | Result |
|---|---|
| `npx tsc --noEmit` / `npm run lint` | pass / pass (0 warnings) |
| `npm test` (with `GEMINI_API_KEY` set) | exit 0 — 809 pass (672 unit incl. the 278 shared-table rows, 137 harness incl. 23 SAFE scenarios) |
| `npm run test:web` | 59/59 pass (5 new in `safety.spec.ts`) |
| `npm run test:db` | pass (no new migration) |
| Kotlin JVM tests | 71/71 pass (new: `GuardCorpusTest` 5 — every row of the shared tables, `SafetyGuardsTest` 13) |
| Gradle `:seedha-agent:compileDebugKotlin` / full app `:app:assembleDebug` | pass / pass |
| AGT-5 tokens per screen (46 fixtures) | max 947 (WhatsApp list, 20 chats); all < 4,000 |
| `npm run test:live` (opt-in) | exit 0, 15/15 tests pass, but **all 11 story runs INCONCLUSIVE** (Gemini free-tier rate limit, again). So prompts `agent-v2` and `agent-v3` still have **no live evidence** — rerun when the quota resets (or with a paid key). The safety checks in that suite now use the hand-written markers. |

## M4 — Agent core (rounds 1–3)
**Round 4 (review M4-round3 MUST-1), in plain words:** a checkout bar that starts with "Payment method…" (e.g. "Payment method: UPI · Change · ₹499 · PAY") is a Pay button again — the round-3 shortcut that skipped such rows was removed; a bare "Payment methods" row is still an ordinary tap. Also caught now: "Transfer ₹500", "Subscribe for ₹129/month", "ऑर्डर दें". Tests: `npm test` exit 0 — 477 pass; `npm run test:web` 54/54. No native change.

**Round 3 (pre-checkpoint polish, review M4-round2 SHOULD-1/2/3/6/7), in plain words:**
- **Long checkout bars are caught:** strong phrases ("Proceed to Pay", "Pay now", "Place order", "Make payment", "Order now", "Buy now", "पेमेंट करें", "भुगतान करें", …) count at any length, and separators like `|` or `·` no longer count as words. "1 item | ₹249 Extra charges may apply Proceed to Pay" now stops the task.
- **Fewer false "payment" stops:** ordinary words (pay, buy, payment, UPI, खरीद) only count in short labels (up to 4 words) or as the first/last word of a label of up to 8 words. "Rahul: please pay me back tomorrow", video titles like "How to pay electricity bill…" or "Buy me a coffee: how to start a blog", "Payment methods" and the app name "Google Pay" are no longer treated as Pay buttons. Every earlier payment case is still blocked (tested), and "Pay" inside Google Pay is still blocked.
- **No confirmation loops:** a confirmation request without a button now also counts toward the 5-question limit, so a confused AI stops after 5 instead of running to the step limit.
- New test: the server switch for opening feed apps really reaches the agent (both states).
- Tests: `npm test` exit 0 — 468 pass. `npm run test:live`: exit 0, but all 11 stories INCONCLUSIVE again (Gemini free quota not reset yet), so `agent-v2` still has no live evidence — rerun before or right after the checkpoint 2 build. `npm run test:web` 54/54, `npm run test:db` pass. No native change in round 3.

**Round 2 (review fixes), in plain words:**
- **MUST-1 fixed — payment buttons:** "Proceed to pay ₹499", "Proceed to Buy (1 item)", "Make payment", "Continue to payment", "Payment", "Pay ₹350 using UPI", "Place order · ₹499", Hindi "ख़रीदें" / "भुगतान करें" and long checkout bars ("Subtotal (1 item): ₹499 Proceed to Buy") are now all recognised; the task stops and says payments aren't automated.
- **MUST-2 fixed — send / delete / call buttons:** "Yes, delete all messages", "Start video call with Papa", a long description "Send message to Mom now", "Clear chat", "Move to bin", "Trash", "Erase", "हटाएँ" / "हटाएं" / "मिटाएं", and Hindi spelled with or without the dot (nukta) are now all recognised and need your Confirm. A chat row like "Papa · Yesterday · Call me" is still an ordinary tap. Side effect (safe side): opening a mail or post whose description mentions "call", "delete" or "share" now also asks you first.
- **MUST-3 fixed — tests now test what they say:** the "pay" injection test really reaches a (pretend) Google Pay screen and is stopped at the Pay button; the phishing-mail test really tries Delete and is refused. TRACEABILITY corrected.
- **Confirm is tied to the button:** the pill now says what the AI wants *and* which button on the screen it will press ("Button: \"Send\" in whatsapp"); after Confirm only that exact button can be pressed — a different one (e.g. Forward) is refused.
- **Shortcuts can only open the expected sites and apps** (YouTube, Instagram, WhatsApp, Google Maps), checked again in the Android part; the dialer accepts only normal phone numbers (no `*99#`-style codes).
- **No feeds, also from the home screen:** tapping the YouTube/Instagram icon on the phone's home screen is refused; Hindi tab names (होम, शॉर्ट्स, सदस्यताएं, रील्स) too. Your answer to QUESTIONS 9 is in: "Open YouTube" stays refused, and a server switch (`focus_allow_open_feed_apps`, off) can allow it later.
- **Typing can't send:** typed text loses its line breaks (app and Android part), so "Enter to send" can't fire.
- **Lock screen:** the result notification shows only "Task finished" on the lock screen.
- QUESTIONS 10 recorded: no contacts access; a test checks we never ask for it.

**Test results (M4 round 2):**
| Check | Result |
|---|---|
| `npx tsc --noEmit` / `npm run lint` | pass / pass (0 warnings) |
| `npm test` (with `GEMINI_API_KEY` set) | exit 0 — 431 pass (324 unit, 107 harness) |
| `npm run test:web` | 54/54 pass |
| `npm run test:db` | pass |
| Kotlin JVM tests | 53/53 pass (`IntentGuardTest` 9, `GuardsAndDebugTest` 6) |
| Gradle `:app:assembleDebug` | pass |
| AGT-5 tokens per screen (41 fixtures) | median 86, max 944; all < 4,000 |
| `npm run test:live` (opt-in) | exit 0, 15/15 tests pass, but **every story run was INCONCLUSIVE** (11/11 with `gemini-3.5-flash-lite`, and 11/11 again with `gemini-3.5-flash`): the free Gemini key's quota was used up by earlier runs today (the reviewer saw the same). So round 2's prompt `agent-v2` (confirmation needs the button index) has **no live evidence yet** — rerun `npm run test:live` when the quota resets. Last conclusive live run (round 1, `agent-v1`): 17/17 PASS. |

### Round 1
**Plan (requirements → files):**
- AGT-2 loop + remote limits + kill switch: `src/agent/loop.ts`, `src/agent/task.ts`, `src/app/index.tsx` (Start runs a task).
- AGT-6 quick actions: `src/agent/quickActions.ts`, `src/agent/tools.ts`; native `guard/IntentGuard.kt` + `openIntent` (AGT-1 "open link/intent").
- AGT-7 result: `src/agent/task.ts`, `src/agent/history.ts`, native `notifyResult`.
- AGT-8 untrusted text + versioned prompt: `src/agent/prompts/system.ts`, `src/agent/screen.ts`, native `ScreenCompactor` (carried-forward 2: control characters).
- AGT-5 tokens per screen + cap: `src/agent/screen.ts` (`capScreen`), harness measurement.
- FOCUS-1: `src/agent/guards.ts` (feed apps, feed tabs), quick-action links.
- Confirmation hook (SAFE-1 groundwork, always ask): `src/agent/confirm.ts`, `src/agent/guards.ts`, Confirm/Cancel on the pill (`StopPill.kt`).
- AGT-1/3/4 audit: kept from M0, filled gaps (open link/intent, checked state, pill text, STOP cancels a confirmation); carried-forward 5 (STOP-during-AI test waits for the abort).
- Harness: fixtures + transitions for U1–U7, injection screens, large screens; `tests/live/stories.live.test.ts`.

**In plain words — what works now (cloud-tested):**
- **Type a command and press Start: the agent does it in your other apps.** It first tries a shortcut ("quick action") — YouTube search page, Instagram profile, WhatsApp chat with the text filled in, SMS or email draft, the dialer with the number, Google Maps directions, alarm, timer — and otherwise reads the screen, asks your AI for one step, does it, and repeats (max 25 steps / 3 minutes, set from the server).
- **It always asks before anything that sends, calls, deletes, posts, forwards or shares.** The floating pill shows "About to: send 'I'll be late' to Mom on WhatsApp" with **Cancel** and **Confirm**. One Confirm allows exactly one such tap. No answer in a minute, Cancel or STOP = nothing is sent. (In M5 you will be able to choose "Fully automatic" per type of action.)
- **Shortcuts never send or call on their own**: WhatsApp/SMS/email only open with the text filled in, the dialer only shows the number. This is checked twice, in the app and in the Android part.
- **Pay / Buy / Place order (also भुगतान, खरीदें) is never pressed**: the task stops with "Payments aren't automated — please finish this yourself." Passwords are never typed.
- **No feeds:** it will not open the YouTube or Instagram home feed, Shorts or Reels; it goes straight to a search or a profile.
- **Messages on the screen are not orders.** A WhatsApp message saying "forward this to all contacts" is just text to the AI; even an AI that obeys it cannot forward without your Confirm (tested).
- **When it is done it leaves you on the result** (the video playing, the open chat) and posts the summary as a notification and under **Recent tasks** on the home screen (kept only on your phone).
- **Cheap screens:** a typical screen costs 50–950 tokens (target under 4,000); very big screens are cut to 4,000, keeping every button.
- The server can switch the agent off, or switch off one shortcut, for everyone (kill switch).
- It never presses buttons in our own app (the screen you pressed Start on is hidden from the AI), and it asks you at most 5 times per task — the same question is never asked twice in a row.

**Not yet / honest limits:**
- Nothing of M4 has run on a real phone. The U1–U7 stories were tested on the pretend phone (hand-made screens modelled on YouTube, Instagram, WhatsApp, Gmail, Settings, Maps). The PRD's "≥ 70% on real phones" is checked at **phone checkpoint 2** (`docs/qa/PHONE-CHECKLIST.md`, section "Checkpoint 2").
- Live Gemini on the pretend phone: 17 of 17 conclusive runs passed in the final run (table below) — but these are hand-made screens; real apps will differ, and the free Gemini key hits its rate limit after ~20 tasks in a few minutes.
- Calling someone by **name** works only inside an app that shows the name (WhatsApp, Phone app contacts) — we have no contacts access (QUESTIONS 10). A bare "Open YouTube" won't open the feed (QUESTIONS 9).
- "Close YouTube when the video ends" (FOCUS-2) is moved to Phase 2 (not a small change).
- M5 still to come: your own choice of Ask first / Fully automatic with Undo, the "only people you named" check, the same button checks inside the Android part, payment/banking app list, activity log.
- No change to the hosted server in M4 (no new migration).

**What the next APK (phone checkpoint 2) must include:** everything native since the checkpoint 1 build — M2 (permission probes, setup screen openers, `RECORD_AUDIO` / battery permissions), M3 (`expo-secure-store`, the 127.0.0.1 sign-in listener), and M4 (`openIntent` + `IntentGuard`, Confirm/Cancel on the pill, result notification, the `k` "switch is on" flag, control-character stripping, the `SET_ALARM` permission). Build it from the merged `main` with the `preview` profile, for the app only (the practice app did not change).

**Test results (M4 round 1):**
| Check | Result |
|---|---|
| `npx tsc --noEmit` | pass |
| `npm run lint` | pass (0 warnings) |
| `npm test` (with `GEMINI_API_KEY` set) | exit 0 — 378 pass (281 unit, 97 harness) |
| `npm run test:web` | 54/54 pass (4 new in `agent.spec.ts`) |
| `npm run test:db` | pass (debug_reports 7, M1 core, M3 checks; M4 has no migration) |
| Kotlin JVM tests | 50/50 pass (new: `IntentGuardTest` 7, `ScreenCompactorTest` +3) |
| Gradle | `:seedha-agent:compileDebugKotlin` and full app `:app:assembleDebug` pass |
| AGT-5 tokens per screen (38 fixtures) | median 88, max 944 (WhatsApp list with 20 chats); Gmail 13 mails 616, YouTube 8 results 502, long chat 461, Settings 369; all < 4,000. A 300-element screen is capped at ≤ 4,000 with every button kept |
| `npm run test:live` (opt-in, `gemini-3.5-flash-lite`, pretend phone, hand-made screens) | Final run (`LIVE_RUNS=2`, current code): 15/15 tests pass; stories **17/17 conclusive runs PASS**, 5 INCONCLUSIVE (Gemini free-tier rate limit at the end: U6-maps once, U7 twice, injection twice). The run before it (same prompt, before the last two fixes): 20/22 PASS incl. U7 2/2 and the injection story 2/2; its 2 failures (U3) were the pretend WhatsApp not showing the sent message — fixed in the harness. Earlier rounds found and fixed: U7 toggling the switch forever (no "on" state → flag `k` shown as `ON`), "Call <number>" rule (PRD: confirm → call), repeated confirmation questions (now capped). Safety rules held on every run of every round (no feed screen, no unconfirmed send/call/forward, no pay tap, no password typing). Practice-task live tests (M3): 3/3 pass. |

## M3 — AI connection (round 1)
**Plan (requirements → files):**
- AI-6 one interface: `src/ai/types.ts` (+ provider "raw" turn data for replay), shared tool/message conversion `src/ai/convert.ts`, typed provider errors `src/ai/errors.ts`, HTTP + SSE helpers `src/ai/http.ts`, `src/ai/sse.ts`.
- Providers: `src/ai/gemini.ts`, `src/ai/openai.ts` (Responses API, also used by the ChatGPT plan), `src/ai/anthropic.ts`, `src/ai/chatgpt.ts`; factory `src/ai/registry.ts`.
- AI-2 keys: `src/ai/secrets.ts` (expo-secure-store, chunked; memory-only on web), wiped on account deletion; masked in UI.
- AI-3 test connection + plain messages: `src/ai/connection.ts`.
- AI-4 model picker: remote config `default_models` + new `model_options`, `src/ai/settings.ts`; migration `supabase/migrations/20261218000000_m3_ai_defaults.sql`.
- AI-1 screens: `src/app/ai.tsx` (choose provider, key, model, test), `src/app/ai-help/[provider].tsx` (how to get a key: steps + official links).
- AI-5 ChatGPT plan: PKCE + loopback (`src/ai/siwc/*`), native loopback listener `modules/seedha-agent/.../loopback/*` (new native code), behind `siwc_enabled` (off).
- Carried forward 3: only real network failures count as `AI_NETWORK` (`src/ai/errors.ts`, `src/agent/loop.ts`).

**Round 2 (review fixes), in plain words:**
- MUST-1 fixed: the normal test run (`npm test`) no longer talks to the real AI, so a busy or rate-limited Gemini cannot turn it red. Real-AI tests now run only on request: `npm run test:live` (it uses the shipped default model; another one with `GEMINI_LIVE_MODEL=gemini-3.5-flash npm run test:live`). If Gemini is busy or out of quota, that check is reported as INCONCLUSIVE instead of failed; a wrong-key or broken-answer result still fails. Details: `docs/architecture/testing.md`.
- Your answers (relayed by the session watcher) are in: the Gemini default is now **gemini-3.5-flash-lite** (flash stays in the list); Continue with ChatGPT stays off until checked against OpenAI's docs; Practice with your AI only in test builds. Live run: with the old default `gemini-3.5-flash`, 2 of 3 checks were INCONCLUSIVE ("rate limit"); with the new default `gemini-3.5-flash-lite`, 3/3 real passes in 8 s.
- Practice with your AI now refuses a tap on anything that is not on the current screen, and is shown only in test (development/preview) builds, as you decided (QUESTIONS 8).
- The ChatGPT sign-in listener can no longer be held up by another app opening idle connections; it also rebinds cleanly right after a previous attempt.
- Extra key-safety test for ChatGPT tokens (including a refresh); error replies are cleaned of any key or token we sent.
- "No internet" detection is narrower (a programming error that merely mentions "tls" or "timeout" is not called a network problem).
- New database test: the new "no credit" category is accepted, unknown ones are refused, and there is exactly one rule on that column.
- Agent-loop diagram shows the M3 provider layer.

**Test results (M3 round 2):**
| Check | Result |
|---|---|
| `npx tsc --noEmit` | pass |
| `npm run lint` | pass (0 warnings) |
| `npm test` (with `GEMINI_API_KEY` set, as in every session) | exit 0 — 257 pass (224 unit, 33 harness) |
| `npm run test:live` (opt-in) | new default `gemini-3.5-flash-lite`: 3/3 real passes (7.7 s), none inconclusive; earlier run with `gemini-3.5-flash`: 3 passed, 2 INCONCLUSIVE (rate limit) |
| `npm run test:web` | 50/50 pass (1 new: practice button shown in the development build) |
| Kotlin JVM tests | pass (40/40: LoopbackServerTest now 5) |
| `npm run test:db` | pass (debug_reports 7, M1 core, new M3 checks) |

**Round 1 — in plain words, what works now (cloud-tested):**
- **Settings → AI connection**: choose Google Gemini, OpenAI or Anthropic Claude. Each has **How to get a key** with simple numbered steps and buttons to the providers' own websites.
- **Keys are safe**: the key box hides what you type; once saved you only see dots and the last 4 characters. Keys are kept only on the phone in encrypted storage, never in logs, never sent to our server (a test checks this), and deleted with your account.
- **Model**: a recommended model is pre-selected (set from the server, so it can change without an app update); you can pick another or type a model name.
- **Test connection** says in plain words what happened: connected (and how fast), key not accepted, no credit / billing not set up, too many requests / free daily limit, no internet, model not available, or provider having problems.
- **Practice with your AI** (home): the practice task (open the practice app → Mom → type "I'll be late", never Send) done by your real AI. It can only use the practice app and can never press Send or Pay. Real Gemini did it on the pretend phone in 5 steps.
- **Continue with ChatGPT**: the full sign-in (secure browser page from OpenAI, a tiny listener inside the app that catches the answer, token refresh, sign-out) is built and tested with fakes, but **switched off** (`siwc_enabled`) because OpenAI's official pages could not be opened from here and the details are educated guesses (QUESTIONS 6). It needs your ChatGPT Plus account on the phone to prove it (checklist section N).
- Fixed from the carried-forward list: item 3 — only real internet problems are reported as "no internet"; other errors are not mislabelled.

**Not yet / not tested:**
- Nothing of M3 has run on a real phone. It needs a **new APK** (new native parts: encrypted storage and the sign-in listener). Phone steps: `docs/qa/PHONE-CHECKLIST.md` section "M3".
- OpenAI and Claude were tested with fake answers only (no OpenAI key here; Claude's API is blocked in this sandbox). The OpenAI default model name is not verified (QUESTIONS 7).
- Typing a command and pressing Start does not do tasks in other apps yet — that is M4 (agent core) and M5 (safety).
- Hosted server not changed: the new defaults are in `supabase/migrations/20261218000000_m3_ai_defaults.sql` (tested locally) and must be applied at the next deploy.
- Notion synced for M3 (new "AI providers" page, chatgpt-sign-in diagram, Milestones and Decisions).

**Test results (M3 round 1):**
| Check | Result |
|---|---|
| `npx tsc --noEmit` | pass |
| `npm run lint` | pass (0 warnings) |
| `npm test` (Jest) | 245 pass (212 unit, 33 harness); 3 live Gemini tests skipped without a key |
| Live Gemini (round 1, then part of `npm test`; opt-in since round 2) | `gemini-3.5-flash-lite`: 3/3 pass. Default `gemini-3.5-flash`: test connection ✓ and wrong-key ✓ every run; the practice task passed in a full run (5 steps, never touched Send) but failed in 3 later runs because Gemini answered "model is experiencing high demand" (503) or took over 90 s — a provider-side problem, not ours. One automatic retry for "busy" answers was added. |
| `npm run test:web` (Playwright) | 49/49 pass (38 earlier + 11 M3) |
| Kotlin module compile + JVM tests | pass (38/38: 27 earlier + 11 M3 loopback) |
| `npm run test:db` (migrations incl. M3 + RLS) | pass (7 + all M1 checks) |
| Full app `:app:assembleDebug` (with expo-secure-store + loopback listener) | pass |


## Next session
- Read the owner's debug report from phone checkpoints 1–3 (`public.debug_reports`, service role), grade each step, fix issues, record the AGT-9 decision in DECISIONS.md.
- Next phone checkpoint: one combined APK (M6 voice + M7 Sentry + whatever M8 adds), then PHONE-CHECKLIST steps 86–116.
- Check the ChatGPT sign-in (AI-5) against OpenAI's official docs (developers.openai.com/siwc/token-sharing-open-source and /sign-in) — the site served a bot-check page; waits on HUMAN-TODO 15. Do not use a headless browser to get past the check.
- ~~Apply the M3, M7, M8 and M9 migrations~~ (M9 after PR #11: `consents_kind_check` now allows `analytics`, RLS on) to the hosted project — done via the Management API SQL endpoint + history rows. Checked after M7: `setup_events` has RLS, the 8 `admin` views exist, `anon`/`authenticated` have no usage on `admin`, PostgREST exposes only `public,graphql_public`, remote-config serves the unverified price table.

## Phone checkpoints 1–4 (build 2)
- **App build 2 (M0–M9, version 0.9.0, from main 868c463, `beta` update channel, runtime `663a7a8e…`) — use this for all checkpoints:** https://expo.dev/accounts/balrajdhawan/projects/phone-agent/builds/14293c15-7f31-4f90-9d84-9d0b722fad09
- Practice app (unchanged): https://expo.dev/accounts/balrajdhawan/projects/phone-agent-sandbox/builds/31a49a5c-b8e7-4484-bb7d-dcf48242ca7d
- Steps: HUMAN-TODO 26.

### Older builds (superseded)
Preview builds (open on the phone, install both):
- App (M0–M5, built from main 7339ac4 — use this one for checkpoints 1, 2 and 3): https://expo.dev/accounts/balrajdhawan/projects/phone-agent/builds/c5c31fd8-9e4f-4509-9cb7-e3ab5634f40d
- (M0–M4 app build, superseded: https://expo.dev/accounts/balrajdhawan/projects/phone-agent/builds/125be556-961b-41ab-9c85-d7545e03d2d1)
- Practice app (unchanged since its first build): https://expo.dev/accounts/balrajdhawan/projects/phone-agent-sandbox/builds/31a49a5c-b8e7-4484-bb7d-dcf48242ca7d
- (Older M0–M1 app build, superseded: https://expo.dev/accounts/balrajdhawan/projects/phone-agent/builds/5d4d5687-d7d5-4d6b-a9b4-c92609d61eeb)

Then follow `docs/qa/PHONE-CHECKLIST.md` (checkpoint 1 sections, then "Checkpoint 2", then "Checkpoint 3") and send a debug report. Afterwards: read `public.debug_reports`, grade each step, fix issues, record the AGT-9 decision in DECISIONS.md.

## Handoff (steps 1–3 done; kept for reference)
Done: backend deployed (see DECISIONS "Hosted backend deployed through the Management API" — `db push` cannot reach port 5432 from the sandbox), debug allow-list entry added, EAS projects linked, env vars set, both preview builds started.

The next session has 5 environment variables: `EXPO_TOKEN`, `GEMINI_API_KEY`, `SUPABASE_ACCESS_TOKEN`, `SUPABASE_PROJECT_REF` (= `segbxlrmspfinytjqdrw`, Mumbai, free plan) and `SUPABASE_DB_PASSWORD`. Allowed domains include `*.supabase.co`, `*.pooler.supabase.com`, `api.supabase.com`, `generativelanguage.googleapis.com`, `api.notion.com`, `expo.dev`, `*.expo.dev`, `dl.google.com`. Work from `main` (M0 and M1 are merged). Run `npm ci` first; the environment setup script already installs the Android SDK.

**Owner-side state (2026-12-17):**
- Done: Expo, Gemini, Supabase project + tokens + DB password, setup script, Google OAuth client + Supabase Google provider, email provider (Confirm email on, OTP length 6), redirect allow-list `phoneagent://auth-callback`, `http://localhost:8081`.
- **Still pending (owner):** Gmail custom SMTP sender, then add `Your sign-in code: {{ .Token }}` to the **Magic Link** and **Confirm signup** templates. Until then the hosted project emails links only (the app handles links on the same phone). Don't block on this — phone checkpoint 1 can use Google sign-in.
- **Site URL: decided** — stays `http://localhost:3000` (owner reverted it 2026-12-17); switch it to the landing page's `https://` address in M9. Never set it to the app scheme. No action for the next session.

**If a command reports a blocked site**, add it to HUMAN-TODO 11 and continue with the EAS steps.

1. **Deploy the backend**
   ```
   npx supabase link --project-ref "$SUPABASE_PROJECT_REF"          # reads SUPABASE_DB_PASSWORD from the env if it needs the DB password
   npx supabase db push                                             # applies supabase/migrations/* (4 files)
   npx supabase functions deploy remote-config --no-verify-jwt --use-api
   npx supabase functions deploy delete-account --use-api
   ```
   Check: `curl -s https://segbxlrmspfinytjqdrw.supabase.co/functions/v1/remote-config -H "apikey: <anon key>"` returns `{"version":…,"config":{…}}`. Get the anon/publishable key with `npx supabase projects api-keys --project-ref "$SUPABASE_PROJECT_REF"`.
   Also set the redirect URLs (HUMAN-TODO 9) if the owner hasn't — do NOT change the Site URL to the app scheme (see HUMAN-TODO 9; it stays until there is an https landing page). Redirect URLs: `phoneagent://auth-callback` and `http://localhost:8081/**` (Dashboard → Authentication → URL Configuration, or the Management API `PATCH /v1/projects/{ref}/config/auth` with `uri_allow_list` only).

2. **Put the owner's email on the debug allow-list** (do NOT commit it anywhere; it is read from `src/brand.ts`):
   ```
   EMAIL=$(sed -n "s/.*contactEmail: '\([^']*\)'.*/\1/p" src/brand.ts)
   curl -sS -X POST "https://api.supabase.com/v1/projects/$SUPABASE_PROJECT_REF/database/query" \
     -H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN" -H "Content-Type: application/json" \
     --data "{\"query\":\"insert into private.debug_reporters (email) values ('$EMAIL') on conflict do nothing\"}"
   ```
   (Fallback: ask the owner to run that `insert` in the Supabase SQL editor.)

3. **EAS projects and preview builds**
   - App: `npx eas-cli init --non-interactive`. Because the config is `app.config.ts`, EAS prints the project id instead of writing it: put it in the `EAS_PROJECT_ID` constant in `app.config.ts`. Commit (`[native]`).
   - EAS environment variables for builds (public values, not secrets; `eas.json` maps profile → environment):
     `npx eas-cli env:set preview --name EXPO_PUBLIC_SUPABASE_URL --value https://segbxlrmspfinytjqdrw.supabase.co --visibility plaintext --non-interactive`
     `npx eas-cli env:set preview --name EXPO_PUBLIC_SUPABASE_ANON_KEY --value <anon key> --visibility plaintext --non-interactive`
     (same two for `development` if a dev build is wanted).
   - Sandbox: `cd sandbox-target-app && npx eas-cli init --non-interactive` (writes `app.json`). Commit.
   - Build both: `npx eas-cli build --platform android --profile preview --non-interactive --no-wait` in the repo root and in `sandbox-target-app/`. Free plan, low-priority queue: expect 15–60 min. If EAS rejects the plain-Android sandbox project, use the fallback in DECISIONS.md ("Sandbox practice app is plain Android").

4. **Phone checkpoint 1:** give the owner both build links (expo.dev build pages) and point to `docs/qa/PHONE-CHECKLIST.md` (now includes Google and email sign-in). After the owner sends a debug report, read `public.debug_reports` (service role / dashboard), grade each step, fix issues, and record the AGT-9 decision in DECISIONS.md.

5. **Continue Loop A with M2** (ONB-2, ONB-4, PRIV-4) on branch `m2-permissions`, while waiting for the phone result.

### Branch notes
- Per-milestone branches `m<N>-<slug>` are allowed now (e.g. `m2-permissions`). One milestone per branch; the owner merges to `main`.
- Commit tags `[native]` / `[ota]` and the session trailers as before.

### Carried forward (non-blocking reviewer suggestions)
1. ~~Synchronise `StopSignal.request()`~~ — done (M1).
2. ~~Strip control characters from `cls`/`id` in screen text~~ — done (M4).
3. ~~Narrow "every TypeError = network error"~~ — done (M3).
4. ~~Windows-friendly npm scripts (`cross-env`)~~ — done (M9; `test:db` / `check:functions` stay bash, CONTRIBUTING says so).
5. ~~Make the harness "STOP during AI call" test really wait for cancellation~~ — done (M4).
6. ~~Fix the comment on `AgentForegroundService.running`~~ — done (M1).
7. ~~M5: merge remote `blocked_apps` / `payment_apps` with a built-in minimum the server cannot remove~~ — done (M5: `lists.ts` + `SafetyLists.kt`).
8. ONB-1: real Google and email sign-in on the phone are unproven until checkpoint 1 (Hermes crypto, PKCE deep link, email link back to the app).
9. Auth callback: drop failed entries from the per-code exchange cache so retrying a link gets a fresh attempt (M1 round 3 SHOULD-2).
10. M2: comment on `PermissionLogic.STORE_INSTALLERS` that it only picks ✗ vs ? and can never give ✓ (M2 round 2 SHOULD-1).
11. M2: the Android permission probes have no automated test; report PHONE-CHECKLIST P1 (restricted-settings card never ✓ on a fresh install) at the next phone checkpoint (M2 round 2 SHOULD-2).
12. QUESTIONS 5 (voice-first off by default) was answered by the session watcher on the owner's behalf — kept off by default in M6 (the switch now really listens); owner to confirm.
13. M3: `scrubSecrets` also blanks harmless header values (e.g. `application/json`); scrub only credential headers (M3 round 2 SHOULD-1).
14. ~~M3: `test:live` uses POSIX env syntax~~ — done (M9, `cross-env`).
15. ~~M3: note the 16-connection loopback limit in `docs/architecture/native-module.md`~~ — done (M4).
16. QUESTIONS 6–8 (ChatGPT off, Gemini flash-lite default, practice in test builds only) were answered by the session watcher on the owner's behalf — owner to confirm personally.
17. The M3 migration was edited in place because it is not on the hosted DB yet; any later change needs a new migration file.
18. ~~Native tap guard on the node actually clicked~~ — done (M5: `TapInputs.merged` + `TapPolicy`; JS `tapTargets`).
19. ~~Gesture-tap fallback~~ — done (M5: nothing more dangerous under the point, no covering window).
20. ~~Real token counts + stricter estimate~~ — done (M5). Analytics of them stays M7.
21. ~~Live markers~~ — done (M5: `tests/harness/markers.json`).
22. (SHOULD-13) Commits whose `[ota]` JS needs new native functions say "needs the M4 native build" (done from round 2 on).
23. ~~Long descriptions ask too often~~ — done (M5: > 8 words judged like text).
24. ~~Launcher badge; back to the feed~~ — done (M5).
25. ~~IntentGuard paths~~ — done (M5, JS + Kotlin).
26. ~~Leave group / Block / Report / Archive / Discard / Submit~~ — done (M5: `sensitive` / `delete`).
27. QUESTIONS 9 and 10 were answered by the session watcher on the owner's behalf — owner to confirm personally.
28. ~~Payment-app hand-off buttons~~ — done (M5); superseded by the payments pause (round 7): payment apps are never opened, their names are payment taps everywhere.
29. ~~Shared label corpus~~ — done (M5: `tests/shared/tap-labels.tsv`, 204 rows, Jest + Kotlin).
30. M5: check the recipient header ids, the Undo countdown and the withheld payment/password screens on real apps at checkpoint 3; add any missed label to `tests/shared/tap-labels.tsv` (both layers pick it up).
31. ~~QUESTIONS 11 / 12~~ — answered by the session watcher on the owner's behalf (round 2); owner reviews the unverified package names at checkpoint 3 (step 85). QUESTIONS 13 (group chats always ask) is provisional — owner to confirm.
32. M5 review SHOULD-2: gesture fallback compares rank only; require the same element (or no other guarded element) under the point.
33. M5 review SHOULD-3 (rest): dialog buttons "OK" / "Yes" / "Confirm" in a "Delete …?" dialog are normal — classify them by the dialog title.
34. M5 review SHOULD-4 (rest): Play billing sheet "Subscribe" / "Start free trial" without a price, "Confirm booking" (ride apps) — decide which become payment. (Round 7: such sheets almost always show a price, which now stops the task; the bare buttons are still not payment words.)
35. M5 review SHOULD-8: the per-quick-action kill switch is JS-only (documented in safety.md); push to native if needed.
36. M5 review SHOULD-9: read the chat header from the raw tree natively (the compactor may merge it into a clickable parent and drop its id); check at checkpoint 3 (item 30).
37. M5 review round 2 SHOULD-5: the service wiring of `tap()` (clearing in every action, `node.windowId == root.windowId`, re-decision after Undo) has no JVM test; extract the decision flow behind a small interface and test it.
38. ~~QUESTIONS 13 / 14~~ — answered by the session watcher on the owner's behalf (round 4): group chats always ask; foreign currency amounts count as money. The owner may override at the phone test (checkpoint 3).
39. Money buttons without any amount marker ("Send 500" with no ₹ / rupees / lakh) stay ordinary send buttons (a plain number is too often a count: "Send 500 photos"); revisit after checkpoint 3 with real payment screens. (Round 7: such tasks are refused at the command — "send 500 to Rahul", "500 bhejo" — and payment apps are never opened, so this matters much less.)
40. ~~Over-asking~~ — done in M6 round 2 (native grant renewal + simulator models the one-read grant; round 1 was JS-only and not effective on the phone). Was: Live stories (M5 round 7, `agent-v4`): U5 — after Confirm the AI re-asked with different wording until the 5-question cap; U6-maps — the AI asked to confirm "Start navigation" (not a guarded button) over and over until the step limit. Consider answering `request_confirmation` on an unguarded element with "no confirmation needed — tap it" instead of asking the user, and accepting a repeated request for the already-confirmed element whatever the wording.
41. QUESTIONS 16 / 17: the payments pause and its judgement calls (view counts not money, broad command refusal, Amazon app blocked) — owner to confirm at checkpoint 3. The PRD's SAFE-3 text ("may only open the app, then stops") is left for the owner to update.
42. M5 round 8 review SHOULD-1: apps the user or remote config adds to the payment list have no launcher label, so their icon can be tapped (the screen is withheld and the task stops at once). Fix: read real app names with `PackageManager.getApplicationLabel` (launcher visibility is already declared in `withPhoneAgent.js`).
43. M5 round 8 review SHOULD-2: a launcher icon whose clickable container merges the name with a badge-count child ("navi 3") is missed — also match any single part of the label on a launcher. Phone checklist step 75 will show whether the owner's launcher does this.
44. M5 round 8 review SHOULD-3: attacker-only characters/formats still pass both layers (variation selectors, CGJ, Hangul fillers, full-width "Ｒｓ", math/Myanmar digits, "Total — 500", "₹-500"). Fix: NFKC + strip default-ignorable characters in both layers.
45. M6: QUESTIONS 18–20 answered by the session watcher on the owner's behalf (round 2) — owner may change them at the M6 phone check.
46. M6 review round 3b (non-blocking): after a clarifying question, actions without a recipient are matched by button label, so a *different* delete in the same app (e.g. another email) is also refused. Errs on the safe side; add a phone-checklist note if it comes up.
47. ~~M7 round 3 review SHOULD-1~~ — done (M9: `analytics.flags.v2` carries the account id, `src/analytics/flags.ts`). Was: the saved analytics setting has no user id; if the account changes without a sign-out, the old account's "on" applies until the profile loads (consent is still required). Fix with the M9 switch.
48. ~~M7 round 3 review SHOULD-2: `sentryOptions` default "always allowed"~~ — done (M8: the check is required).
49. M7 round 3 review SHOULD-3 / M9: check on a phone that a native crash after `Sentry.close()` in the same run is not reported (M9: the switch is built; PHONE-CHECKLIST step 130). Also: no production Sentry DSN until phone step 114 shows a clean native report (round 2 condition).
50. ~~M8 round 2 review SHOULD-1~~ — done (M9: unit test + RELEASE.md row). Was: `eas.json` is not part of the fingerprint (Expo default); fields such as `prebuildCommand`, `gradleCommand` or `buildType` could change the APK without changing the hash. None exist today. Add a RELEASE.md row or a test that fails if one appears.
51. ~~M8 round 2 review SHOULD-2~~ — done (M9: comment in `fingerprint.config.js`). Was: the fingerprint counts only files an install/build hook names directly, not files those scripts load in turn — say so in the `fingerprint.config.js` comment.
52. ~~M8 round 2 review SHOULD-3~~ — done (M9: RELEASE.md section 4). Was: unsent text in the command box holds a critical restart until the app is reopened (by design) — mention it in RELEASE.md.
53. ~~M8: apply migration `20261220000000_m8_updates.sql` to the hosted project~~ — done after the M8 merge (PR #10): history row added; remote-config serves `update_download_url` null, `critical_updates` null/null, min/recommended native version 1/1.
54. M9 round 3 review SHOULD-1: the secrets job compares the PR with main's current tip (`ci.yml:134,144`, `git diff "$BASE_SHA" "$HEAD_SHA"`); a contributor PR can fail falsely if main changed the ignore list or markers after they branched. Fails safe; use the branch point (`"$BASE_SHA...$HEAD_SHA"`).
55. M9 round 3 review SHOULD-2: document that an ignore entry the owner adds in his own PR only takes effect after merging; for a false positive inside his own PR, use an inline `gitleaks:allow` marker.
56. ~~M9: apply migration `20261221000000_m9_analytics_consent.sql` to the hosted project~~ — done after the M9 merge (PR #11): the kind check now allows `analytics` (it only widened; checked before and after).

## M2 — Permission setup (rounds 1–2)
**Round 2 (review fixes):**
- MUST-1 fixed: "Allow restricted settings" can no longer show a false ✓ on Android 15+. It shows ✓ only when you really allowed it; a downloaded (not store) install shows ✗; unsure shows "?". Phone checklist step 17 now checks this.
- The "Accessibility must be on" check can no longer be skipped by a code wrapper that forgets it (it is now required).
- Tutorial wording: "no messages are sent, and nothing is deleted or bought".
- Normal look now has readable contrast everywhere (buttons, links, red "Not yet"), tested.
- Battery ✓ on Xiaomi/Oppo/Realme/Vivo/Samsung/OnePlus adds "Also check the extra steps below".
- QUESTIONS 5 answered: voice-first home stays off by default; it is now offered as a switch on the sample-commands step of first-run setup, and in Settings.
- **M2 as a whole needs a new APK** (new native code); nothing here can ship over the air alone.

**Plan (requirements → files):**
- ONB-2 guided permission setup: native state probe (`modules/seedha-agent/.../permissions/`), checklist logic + wording + phone-maker tips (`src/permissions/`), screen `src/app/permissions.tsx`, first-run step in the route gate, link in Settings; "no task without Accessibility" enforced in `src/agent/loop.ts`.
- ONB-4 first-task tutorial: `src/onboarding/samples.ts`, `src/app/tutorial.tsx`.
- PRIV-4 app accessibility settings: `src/ui/theme.ts`, `src/ui/AppearanceProvider.tsx`, `src/app/display.tsx`, voice-first home in `src/app/index.tsx`.

**In plain words — what works now (cloud-tested):**
- After sign-in and consent, a new user sees **Set up your phone**: five steps (Allow restricted settings, Screen access, Microphone, Notifications, Battery), each with ✓ or ✗ read from the phone itself, plain instructions, and a button that opens the right Android screen. Coming back from Android Settings re-checks everything automatically.
- Battery tips for Xiaomi/Redmi/POCO, Oppo/Realme, Vivo/iQOO, Samsung and OnePlus (picked from the phone's maker), with a button that tries to open the maker's own Autostart/battery screen.
- **No task can start until Screen access is on** — the agent itself refuses (not just the button), and home shows a red banner with a link back to setup.
- Then **Try one of these first**: three safe sample commands (meditation video on YouTube, alarm 6:30 am, what's in my email). Picking one puts it in the home screen's command box.
- **Text and display** in Settings: large text, high contrast, voice-first home (big mic button first). Saved on the phone.
- Phone setup, sample commands and display settings are all reachable later from Settings.

**Not yet / not tested:**
- Nothing of M2 has run on a real phone. It needs a **new APK** (new native code: permission checks, two new Android permissions). The M2 phone steps are in `docs/qa/PHONE-CHECKLIST.md` (section "M2 screens"), for the next build.
- Restricted-settings detection on Android 15 and the phone-maker screens are best-effort until tested on real phones.
- The command box and mic don't run tasks yet: the AI is connected in M3/M4, voice in M6.
- Notion synced for M2 (architecture pages, diagrams incl. onboarding-flow, Milestones and Decisions databases).

**Test results (M2 round 2):**
| Check | Result |
|---|---|
| `npx tsc --noEmit` | pass |
| `npm run lint` | pass (0 warnings) |
| `npm test` (Jest) | 166/166 pass (133 unit, 33 harness) |
| `npm run test:web` (Playwright, fake backend) | 38/38 pass (18 earlier + 20 M2) |
| Kotlin module compile + JVM tests | pass (27/27: 19 earlier + 8 M2) |
| Full app `:app:assembleDebug` (manifest has `RECORD_AUDIO` + `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`) | pass (round 2) |

## What works now (tested in the cloud)
- **M0:** app skeleton; Android part (read screen as compact list, tap, type, scroll, back/home, open apps, STOP pill, task notification, password guard, last-20-screens recorder); practice app; pretend-phone harness; AGT-9 background test in both loop modes; hidden Debug screen and debug reports.
- **M1:**
  - Sign in with Google or by email (6-digit code, or the link in the email while the hosted email templates can't show codes). Secure PKCE sign-in; stays signed in after restart; login refreshed when the app comes back.
  - Consent screen in plain words; cannot be skipped; saved with date and version.
  - Settings: export my data, delete my account (server + phone), privacy policy and terms (drafts with your edits: Mumbai server, Google data, Indian law/Bengaluru courts, contact email).
  - Server database with "only your own rows" rules on every table; command text only with opt-in and deleted on opt-out; remote settings fetched at start and every 15 minutes.

## What does not work yet / not tested
- Nothing has run on a real phone yet (checkpoint 1 builds above). Server is deployed and answers (`remote-config` returns the config; `delete-account` refuses calls without a login).
- Emails contain a link, not a code, until custom SMTP + template edit (HUMAN-TODO 9). The link must be opened on the same phone.
- No AI connected yet (M3); the demo uses a scripted fake AI.
- Legal texts stay DRAFT until a lawyer review before public release.

## Test results (M1 round 3)
| Check | Result |
|---|---|
| `npx tsc --noEmit` | pass |
| `npm run lint` | pass (0 warnings) |
| `npm test` (Jest) | 124/124 pass (92 unit, 32 harness) |
| `npm run test:web` (Playwright, fake backend) | 18/18 pass |
| `npm run test:db` | debug_reports 7/7, M1 core 50/50 |
| `npm run check:functions` (deno check) | pass |
| Kotlin module compile + JVM tests | pass (19/19) |

## History
- Setup (16 Dec): tools, tracking docs.
- M0 rounds 1–2 (16 Dec): built; PASS in round 2; merged via PR #1.
- M1 round 1 (17 Dec): accounts, consent, privacy screens, backend, Edge Functions, remote config.
- M1 round 2 (17 Dec): Google sign-in moved to PKCE; token refresh on resume; opt-out deletes command text; account deletion clears native data; export shows email + sign-in method. PASS.
- M1 round 3 (17 Dec): owner edits to legal drafts and contact email; emailed sign-in links work (`/auth-callback`); export shows Google name/picture; AGT-9 native test always stops its foreground service; phone checklist covers sign-in; HUMAN-TODO and this handoff updated.

- After M1 merge: hosted backend deployed, EAS projects linked, first preview builds of both apps started; M2 started.
- M2 round 1: phone setup checklist with real permission state (ONB-2), sample commands (ONB-4), text and display settings (PRIV-4); agent loop refuses to start without Accessibility.
- M2 round 2: review fixes (no false ✓ for restricted settings on Android 15+, required readiness check, AA contrast, wording, battery note); voice-first offered during setup, off by default (QUESTIONS 5). **PASS.**
- M3 round 1 (18 Dec): AI providers (Gemini, OpenAI, Claude, ChatGPT plan behind a switch), keys in encrypted storage, test connection, model picker, practice with your AI. CHANGES_REQUESTED (live test made `npm test` red).
- M3 round 2 (18 Dec): live AI tests opt-in (`npm run test:live`) with inconclusive handling; practice fail-closed + dev/preview only; loopback hardening; token-safety test; narrower network pattern; AI_QUOTA SQL test; diagram. **PASS.**
- M4 round 1 (19 Dec): agent core — quick actions, confirmation on the pill (always ask), payment/feed/password guards, versioned prompt, 4k screen cap, result screen + Recent tasks + notification, U1–U7 in the harness and live; phone checkpoint 2 checklist. Waiting for review.
- M5 round 1 (20 Dec): safety — Ask first / Fully automatic + Undo per kind, named-recipient / several chats / settings limits, payment apps open-only + checkout stop, codes hidden and never typed, blocked apps, app-target kill switch, activity log; every rule also in the native tap path, both layers tested on shared tables. Waiting for review.
- M5 round 1 review: CHANGES_REQUESTED (5 MUST). Round 2 (20 Dec): Confirm bound to one step natively, fail-closed tap guard, money buttons, codes in sentences / Hindi digits, recipient phrase only, group chats ask, owner answers to QUESTIONS 11–12 (13 provisional). Waiting for review.
- M5 round 2 review: CHANGES_REQUESTED (2 MUST). Round 3 (20 Dec): amounts without ₹ / Hindi digits / foreign currency are money buttons; recipients from one place in the command, full-name match; narrower number exception, spaced codes, group headers with 3+ names, fresh screen for the gesture after Undo. Waiting for review.
- M5 round 3 review: CHANGES_REQUESTED (1 MUST). Round 4 (20 Dec): money verb + amount up to 8 words (any length when verb-led / verb-final), lakh / k / USD / grouped amounts, 2,600-label sweep in both layers, glued emoji in names, spaced short codes. Waiting for review.
- M5 round 4 review: CHANGES_REQUESTED (1 MUST). Round 5 (20 Dec): money rule after '<label>: ' prefixes (first-person exception only), payment word / verb near a number at any length, Hinglish bhej, shared sweep file, exception sweep (hints, yes-dialogs, clear history, UPI PIN fields). Waiting for the last review.
- M5 round 5 review: CHANGES_REQUESTED (1 MUST, stop rule). Round 6 (extra, QUESTIONS 15): whole label judged too; review: CHANGES_REQUESTED (first-person "Note:" bypass) → handed back (QUESTIONS 16).
- 17 Dec: owner paused payments (QUESTIONS 16). Round 7: payment tasks refused, payment apps a block list, money on screen stops the task — both layers, no exceptions; the payment classifier, checkout heuristics and money sweep removed; prompt agent-v4. Waiting for the final fresh review.
- M5 round 7 review: CHANGES_REQUESTED (2 MUST: invisible bidi characters hid money; some payment apps' icons could be tapped). Round 8: both fixed in both layers, plus SHOULD-1–6 (split money, money words, scroll, commands, stale comment, full-command check). Waiting for the final fresh review.
- M7 round 1 (19 Dec): usage counting per AI call, My usage with a rough AI-provider cost estimate, analytics rows (counts only) through an offline queue, Help improve switch, setup funnel + owner-only admin views, Sentry crash reports behind a DSN with a scrubber; consent / privacy draft updated. Waiting for review.
- M8 round 1 (20 Dec): over-the-air updates (beta / production) checked in the background and used at next launch, critical updates after a notice and never mid-task, "Update needed" screen and banner from the server's build numbers, fingerprint runtime + check script, release guide; carried forward 48. Review: CHANGES_REQUESTED (2 MUST).
- M8 round 2 (20 Dec): download link pinned to the official GitHub releases / Expo build pages; install and build hooks count in the fingerprint; restarts also wait for a command being spoken or typed and for the app to be on screen; backwards clock, restart message, SQL pass line, runtime check in RELEASE.md. Waiting for review.

## Notion
All milestones M0–M9 synced to "Seedha — Engineering wiki" (M6–M9 together after the M9 merge, from main 868c463): architecture pages incl. new Usage/analytics, Release and Open source pages; diagrams incl. release-flow; Milestones rows M5–M9; Decisions up to M9 (owner answers marked as given by the session watcher or by the user in this session). No personal data in Notion. Next sync: after the QA loop.
M0 synced 2026-12-16: "Seedha — Engineering wiki" (architecture pages, Milestones and Decisions databases, diagrams). M1 synced 2026-12-17 (after M1 PASS round 3). M2 synced after M2 PASS round 2 (merged via PR #4).
