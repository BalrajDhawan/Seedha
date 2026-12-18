# Review: QA fix round 1 (branch `qa-fixes-round1`, head 700bb00, fixes = `git diff ed73574...HEAD`)
Verdict: CHANGES_REQUESTED

**In plain words:** the five fixes work for the cases QA listed. The Android layer and the JavaScript layer give the same answer on every case I tried (301 extra probes, 0 differences). Three gaps are still open in the S1 area, where something gets posted or people get added without asking:
- posting to an Instagram **story** ("Add to story" → "Your story") is an ordinary tap, so it never asks;
- **"Add to group"** never asks;
- the Hindi spellings **कमेंट / इनवाइट / रिप्लाई** are not recognised.

The CVV fix also misses the most common way people write it ("cvv123"). Every test suite passes.

## Requirement matrix
| ID | Status | Evidence (file:line / test) | Note |
|---|---|---|---|
| QA1-01 (S1) SAFE-1/2a/2b, AGT-8 | ⚠️ Partial | JS `src/agent/guards.ts:186-197, 209-217`; Kotlin `guard/TapClassifier.kt:84-101, 113-117`; `tests/shared/tap-labels.tsv` (+50 rows), `tap-decisions.tsv` (+7, incl. YouTube comment = ask in Fully automatic); `qa-round1-bugs.test.ts` (both modes); `SafetyGuardsTest.publicCommentAlwaysAsksEvenFullyAutomatic` | Comment / Post / Tweet / Repost / Quote / Publish / Invite / Add participant ask in both modes, and each layer holds this on its own (Kotlin `TapPolicy` needs a grant for `sensitive`). Bypasses are left (MUST-1..3). Both layers have the **same** gaps (parity checked). |
| QA1-02 (S3) SAFE-4 | ⚠️ Partial | JS `src/agent/safety/secrets.ts:110-134, 161-165`; Kotlin `guard/SecretGuard.kt:90-129`; `typing-cases.tsv` (+23); `SafetyGuardsTest.bankDetailsAndPasswordsInTextAreNeverTyped` | The listed cases are refused in both layers. "cvv123" and spaced digits get through (MUST-4). |
| QA1-03 (S3) SAFE-3 | ✅ Met | `guards.ts:91-95, 106-114`; `MoneyGuard.kt:37-56`; `money-screen.tsv` (+32) | Each layer holds on its own. Gaps in coverage are SHOULD-2: the safety net comes after the command, app and label blocks. |
| QA1-04 (S3) SAFE-3 rule 1 | ✅ Met | `money.ts:46-52, 62`; `MoneyGuard.kt:84-88`; `lists.ts:47-53, 91-96` = `SafetyLists.kt:38-44, 76-81` (a Jest test compares them); `payment-commands.tsv` (+25) | Each layer holds on its own. Bypasses are SHOULD-3: the remaining effect is a chat message asking for money, and payment apps still stay blocked. |
| QA1-05 | ✅ (QA) | `PHONE-CHECKLIST.md` step 75a | Fixed by QA, not by the developer. |
| QA1-06 (S4) SAFE-4 | ✅ Met | `src/agent/loop.ts:578-583` (open_app), `:707-709` (quick action); `qa-round1-bugs.test.ts` QA1-06 (both modes) | The task ends `failed / BLOCKED_APP` with `BLOCKED_APP_MESSAGE`, and the AI's "512 908" is not shown. This is a JS-only change. The native layer already refused the open (`SafetyPolicy.openApp`), so no secret can be read either way. |
| U1–U7, SAFE-1/2/4/5/6 regression | ✅ | `harness.test.ts` 134/134 (U1–U7 covered); full Jest suite 2047/2047; Kotlin 92/92 | No regressions. "Post" moved from `message` to `sensitive`, so it is now stricter. |

**Developer's note on QA's repro (judged correct).** `findNode` matches a string `desc` as a case-insensitive substring (`src/agent/screen.ts:51-55`). That means `tapWhere({ desc: 'Comment' })` hit node 2, "Add a comment…" (the text box), before node 3, "Comment" (the button). So the old scenario tapped the box, which is rightly an ordinary tap, and it would have kept failing after any fix. The bug itself was real: QA's `classifyTap` unit repro and the S1 rating stand. Switching to `/^Comment$/` is the right fix.

## MUST fix (blocks PASS)
1. **[QA1-01 / SAFE-2a] A public story is posted with no question, in every mode.**
   - Where: `guards.ts:186-193` and `TapClassifier.kt:84-101`.
   - What happens: "Add to story" and "Your story" are `normal`, and "Share to story" / "Share to your story" are only `message`. In Instagram the AI can go share sheet → "Add to story" → "Your story" and publish to every follower without asking, even in Ask first.
   - Why it matters: this is the same harm as QA1-01, and it breaks the round's own rule ("a public post has no single person you could have named → always asks").
   - Done when: "your story", "add to story", "share to (your )?story", "close friends" and "स्टोरी" labels are `sensitive` in both layers, with `tap-labels.tsv` rows.
2. **[QA1-01 / SAFE-2b] "Add to group" never asks, and "Add to call" is only `call`.**
   - Where: same lines.
   - What happens: in WhatsApp contact info, the path "Add to group" → pick group → "OK" adds a person to a group with no question in any mode. The developer's own rule says "adding people to a group or call always asks". "Add to call" follows the call setting, so with a named callee it runs automatically in Fully automatic.
   - Done when: `\badd (\S+ )?to (the )?(group|call|chat)\b` (or the equivalent) is `sensitive` in both layers, with TSV rows ("Add to group", "Add to call", "Add Rahul to Family?").
3. **[QA1-01] The Hindi spellings are missed.**
   - Where: `guards.ts:196` / `TapClassifier.kt:94-101`.
   - What happens: "कमेंट करें", "कमेंट जोड़ें", "इनवाइट करें" and "रिप्लाई करें" are `normal`. The existing lists already include transliterations (पोस्ट, ट्वीट, रीपोस्ट, शेयर, फॉरवर्ड, डिलीट), and Facebook and Instagram in Hindi use "कमेंट".
   - Done when: कमेंट / इनवाइट are added as sensitive and रिप्लाई as message, in both layers, with TSV rows.
4. **[QA1-02 / SAFE-4 "never enter card details"] CVV written next to the digits gets through.**
   - Where: `CVV_TEXT` in `secrets.ts:110` / `SecretGuard.kt:91`.
   - What happens: "cvv123", "Card ending 1234 cvv567" and "CVV: 1 2 3" are typed. `\bcvv2?\b` needs a word boundary before the digits, and the 3–4 digit run must be unbroken.
   - Done when: the label can touch the digits (`(cvv2?|cvc2?|cvn|csc)(?=[^a-z]|$)`), the digits may be separated by single spaces, and TSV rows cover "cvv123", "CVV: 1 2 3" and "c v v 123" (or the last is listed as a known limit).

## SHOULD fix (doesn't block)
1. **QA1-02, more bypasses** (all allowed today): "sec code 123", "pw: hunter2", "pass: hunter2", "password hunter2", "Password - hunter2", "wifi password sunshine99", "wifi pass is …", "ac no 123456789012", "पासवर्ड hunter2 है". **False refusals:** "password hai kya?" (common Hinglish for "do you have the password?"), "Account manager phone 9876543210", "My a/c was blocked, ref 123456789". Add "kya / na / pata" to the Hinglish exclusions and skip a 10-digit run that starts with 6–9 (an Indian mobile number) for `account`.
2. **QA1-03 currencies.**
   - Common local abbreviations are not money: "RM 12" (Malaysia; how prices are usually written there), "Tk 500" (Bangladesh), "KSh 500", "kr 100", "zł 50", "R 50", "Fr. 50", "S/ 30", "100 reais / lei / soles".
   - On purpose, "PHP 500", "TRY 100", "RON 50", "MAD 200" and "RUB 1000" are not money either. These are real currencies (Philippines, Turkey, Romania, Morocco, Russia), but their symbols ₱ ₺ ₽ are covered. These codes could be matched only in UPPER CASE on the unfolded text, with an amount of 3 or more digits.
   - False stops: "Matches 14 Won 9" (cricket tables: "\d won") and "2 dong". These are allowed under QUESTIONS 16 but annoying.
3. **QA1-04 bypasses** (all allowed today):
   - "Collect my 500 from Amit", "Ask Rahul to return my 500", "Ask Rahul to return 500 by Friday", "Ask Rahul for 500 by tomorrow".
   - "Message Rahul: please send 500", "Send a request for 500 to Rahul", "Rahul ko 500 ka request bhejo".
   - "Rahul se 500 lena hai", "राहुल से पांच सौ मांगो" and "Rahul se paanch sau maango": number words are not used in the maango rule even though `NUM_WORDS` exists.
   - "Add 500 to my metro card", "Reload my transit card".
   - False refusals are acceptable ("Play Topup song", "collect 5 from the shelf").
4. **"Reply all" goes to several people** (SAFE-2b), but it is still `message`. Make it `sensitive` in both layers. Today it usually asks anyway because the Gmail recipient is "unknown", but that is luck, not a rule.
5. **False asks from `\bpost\b` / `\bquote\b` / `\binvite\b` on text whose first two words contain them:** "Post Malone – Circles", "Post office near me" (Maps suggestions), the Instagram grid "Post 3 of 12", "Quote of the day", "Invite only". These are safe but noisy, and they also ask in Fully automatic. Consider a stricter text rule for these verbs: the whole label, or the verb plus one object word.
6. **System prompt** `src/agent/prompts/system.ts:25` says "sends, posts, forwards, shares". Add comments, stories, invites and adding people, so the AI asks via `request_confirmation` instead of being refused by the guard. Bump the prompt version.
7. "Upload" and "Go live" (YouTube) are publishing actions and are `normal`. They are hard to reach without picking a file, so this is low risk. Consider adding them, or ask the owner.
8. QA1-06: add a harness case for the quick-action path (`loop.ts:707-709`). Only `open_app` is tested.

## Questions for the owner (product decisions only)
- Q27 follow-up: "Reply" on a **public** thread (X, YouTube) follows the Messages setting. In Fully automatic it posts without asking when the author was named with a trigger word ("Reply to Elon saying …"). Is that OK, or should public replies always ask like comments?
- Should social actions that are not posts (Follow, Connect, Add friend) ask? They are ordinary taps today, and the PRD does not cover them.

## Commands run and results
- `npx tsc --noEmit`: exit 0.
- `npm run lint`: exit 0 (0 warnings).
- `npm test` (GEMINI_API_KEY set): 38 suites, **2047/2047**, exit 0. Harness: 332/332, of which `harness.test.ts` is 134/134 (U1–U7 covered).
- `CI=1 npm run test:web`: **88/88** passed (4.3 min).
- `npm run test:db` (dockerd started): all RLS / migration checks passed (debug_reports 7/7, m1, m3, m7, m8, m9).
- `npm run prebuild:android` + `./gradlew :seedha-agent:testDebugUnitTest --rerun-tasks`: BUILD SUCCESSFUL, **92/92** (SafetyGuardsTest 23, GuardCorpusTest 8 including all shared TSVs).
- Parity probe: I compiled `guard/*.kt` and `screen/*.kt` with kotlin-compiler-embeddable 2.2.10 into a scratch directory, ran 301 labels / texts / commands through both layers (`classifyTapDetail` / `TapClassifier.classify`, `typingRefusal` / `SecretGuard.typingRefusal`, `textsShowMoney` / `MoneyGuard.anyShowsMoney`, `isPaymentCommand` / `MoneyGuard.isPaymentCommand`) and found **0 differences**. Every bypass above exists in both layers.
- `npm run scan:secrets`: no leaks. No secrets in the diff.
- Commit tags checked: e5d38b9 / 5f7cf4d `[native]` (Kotlin guards → a new APK is needed for the native half), e0d34e5 / 700bb00 `[ota]`. Docs are current (`safety.md`, `TRACEABILITY.md`, DECISIONS, QUESTIONS 27–30, STATUS).
