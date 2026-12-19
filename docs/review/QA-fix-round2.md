# Review: QA fix round 2 (branch `qa-fixes-round1`, head 30b11b7, fixes = `git diff ea39de6..HEAD`)
Verdict: CHANGES_REQUESTED

**In plain words:** all four items from round 1 are mostly fixed, and the Android and JavaScript layers still agree everywhere. I re-ran the 301 round-1 probes plus 305 new ones through both layers and found 0 differences. Every test suite passes. Three things still block a PASS:
- Two of the new **exceptions**, added to cut down false questions and false refusals, reopen the bugs this round is fixing. A "Post …" button with more than three words is an ordinary tap when the second word is not on a short list ("Post all 3 photos", "Post without a caption"). A written-out bank account number is typed when it has 10 digits and starts with 6–9 ("My account number is 9876543210"), or when the words before the number include "number for".
- "Add to group" still misses close variants ("Add to existing group", "Add to groups", "Add to community", "ग्रुप में ऐड करें", and "कॉल में जोड़ें", which is treated as an ordinary call).

## Requirement matrix
| ID | Status | Native alone / JS alone | Evidence | Note |
|---|---|---|---|---|
| QA1-01 (S1), round-1 MUST-1: stories | ✅ Met | both hold | `guards.ts:194-199`, `TapClassifier.kt:79-83`; tap-labels.tsv; `SafetyGuardsTest.storiesGroupAdds…` | "Your story", "Add to story", "Share to (your) story", "Close Friends", "स्टोरी" are all always-ask (`sensitive`). Remaining variants are SHOULD-1. |
| QA1-01, round-1 MUST-2: add to group / call / chat | ⚠️ Partial | both hold for the listed labels, with the same gaps | same lines | See MUST-2. |
| QA1-01, round-1 MUST-3: Hindi spellings | ✅ Met | both hold | `guards.ts:222, 230-235`; `TapClassifier.kt` VERBS / VERBS_HI | कमेंट / इनवाइट / रिप्लाई (करें) are guarded. "कॉमेंट" and "उत्तर दें" are SHOULD-1. |
| QA1-01: new NOISY_FIRST exception | ❌ Regression | both layers have the same hole | `guards.ts:202-203, 268-271`, `TapClassifier.kt:84-89, 181-184` | MUST-1 |
| QA1-01: public replies (Q31), Follow / Upload / Go live / Reply all (Q32) | ✅ Met | both hold | `guards.ts:327-329, 338-346`; `TapClassifier.kt:91-95` | The app list is incomplete (SHOULD-2). |
| QA1-02, round-1 MUST-4: glued / spaced CVV | ✅ Met | both hold | `secrets.ts:110`, `SecretGuard.kt:91` | "cvv123", "CVV:123", "cvv567", "CVV: 1 2 3", "c v v 123", "sec code 123" are refused. |
| QA1-02: account numbers with the new exceptions | ❌ Regression | both layers have the same hole | `secrets.ts:119, 140-143`; `SecretGuard.kt:96, 111-116` | MUST-3 |
| QA1-02: passwords | ✅ Met | both hold | `secrets.ts` PASSWORD_TEXT; `SecretGuard.kt` | "pw: x", "pass: x", "password Hunter2", "Password - x", "wifi password x" and "पासवर्ड x है" are refused; "password hai kya?" is allowed. Gaps are SHOULD-3. |
| QA1-03 currencies (UPPER_CODES; won / dong removed) | ✅ Met | both hold | `guards.ts:94-130`; `money.ts` textsShowMoney; `MoneyGuard.kt` anyShowsMoney | "PHP 2,500", "TRY 1500", "RM 12", "Tk 500", "KSh 500", "kr 100" and "zł 50" stop the task; "Matches 14 Won 9" no longer does. Removing won / dong is fine because ₩, ₫, KRW and VND still count. |
| QA1-04 request-money commands | ✅ Met | both hold | `money.ts:46-60`; `MoneyGuard.kt:84-96` | Every round-1 SHOULD-3 case is now refused. Leftovers are SHOULD-5. |
| QA1-06 quick-action path test | ✅ Met | JS only (native already refuses the open) | `qa-round1-bugs.test.ts` | |
| Prompt `agent-v6` | ✅ | n/a | `src/agent/prompts/system.ts:10, 25` | Names comments, stories, invites, adding people and follows. `agent.md` updated. |
| U1–U7, SAFE-1/2/4/5/6 regression | ✅ | | Jest 2171/2171, web 88/88, Kotlin 93/93 | |

## MUST fix (blocks PASS)
1. **[QA1-01 / SAFE-2a] The NOISY_FIRST exception turns real "Post …" buttons into ordinary taps.**
   - Where: `guards.ts:202-203, 268-271`; `TapClassifier.kt:84-89, 181-184`.
   - The rule: for a label longer than 3 words that starts with post / quote, the first word is dropped whenever the next word is **not** on the `POST_OBJECTS` allow-list. Anything the list doesn't know therefore becomes ordinary.
   - Ordinary taps today, in both layers: "Post all 3 photos", "Post without a caption", "Post anyway without caption", "Post with location tag", "Post selected 3 items", "Post both photos now", "Post again to followers", "Post immediately to followers", and the description "Post button, double tap to activate".
   - Why it matters: this trades an S1 guard (publishing) for fewer false questions, which is the wrong way round. Even in Fully automatic, a false question only costs the user one tap.
   - Done when: the exception is a **deny-list** (drop "post" / "quote" only before known non-verbs such as "malone", "office", "by", "of", or when the text looks like a title, e.g. it contains " – ", " | " or "(official"), or it is removed, in both layers. Add TSV rows for the bypass labels above as `sensitive`, and keep "Post Malone – Circles" and "Quote by Gandhi on peace" as `normal`.
2. **[QA1-01 / SAFE-2b] "Add to group" still misses close variants.**
   - Where: `STORY_AND_ADD` in `guards.ts:198` and `TapClassifier.kt:81`.
   - Still ordinary taps: "Add to existing group", "Add to groups", "Add to community", "Add to channel", and the Hindi / Hinglish "ग्रुप में ऐड करें" and "Group mein add karo".
   - "कॉल में जोड़ें" is classed as an ordinary call (`call`), not always-ask (`sensitive`).
   - Done when: the pattern allows any 0–2 words before the target and plural targets (`add (\S+ ){0,3}to (\S+ ){0,2}(groups?|calls?|chats?|conversations?|community|communities|channels?)\b`), and the Hindi list has "में ऐड", "ग्रुप में जोड़" and "कॉल में जोड़" as sensitive. Do this in both layers, with TSV rows.
3. **[QA1-02 / SAFE-4 "never enter bank details"] The new account-number exceptions let explicit bank details through.**
   - Where: `secrets.ts:119, 140-143`; `SecretGuard.kt:96, 111-116`.
   - Typed today, in both layers:
     - "My account number is 9876543210"
     - "Kotak account 7412345678" (Kotak savings accounts have 10 digits)
     - "A/c 9876543210 IFSC HDFC0001234"
     - "account number for Rahul: 123456789012" and "Account number for salary 123456789012" (the skip word "number for")
     - "acc no 98765 43210"
   - The false refusal I reported in round 1 ("Account manager phone 9876543210") is already handled by the "phone" skip word. The 6–9 mobile rule was not needed for it and reopens the bug.
   - Done when:
     - the 10-digit 6–9 exception applies only when the gap before the number has a phone word, or is dropped;
     - "number for" is removed from `ACCOUNT_SKIP`;
     - the rows above are added to `typing-cases.tsv` as `block`, and "Account manager phone 9876543210" stays `allow`.

## SHOULD fix (doesn't block)
1. **Stories / status:**
   - "Share to Facebook Story" and "Share as story" are only `message`.
   - WhatsApp **Status** ("My status", "Add to status") is a broadcast to all contacts and is `normal`; today the final "Send" only asks because the recipient is "unknown". Add `status` next to `story` (except the bare word "Status").
   - "कॉमेंट करें" and "उत्तर दें" are `normal`.
2. **PUBLIC_POST_APPS** (`guards.ts:338`, `TapClassifier.kt:91`) is missing Instagram Lite (`com.instagram.lite`), TikTok (`com.ss.android.ugc.trill`), Josh (`com.eterno.shortvideos`, large in India), Pinterest (`com.pinterest`), Quora (`com.quora.android`), Bluesky (`xyz.blueskyweb.app`), Tumblr (`com.tumblr`) and Mastodon (`org.joinmastodon.android`). In those apps a Reply still runs automatically in Fully automatic when the author was named.
3. **Passwords:** "the wifi password for home is abc123", "password to wifi is abc123", "pass hunter2" and "pass is abc123" are allowed. False refusals ("Password v2 rollout", "password 2fa enabled") are rare and acceptable.
4. **Currencies:** codes after the amount ("1000 RUB", "500 PHP"), "R 50", "Fr. 50", "S/ 30" and "50 zł" are not money. New false stops ("RM 2 rooms", "Tk 2 hours", "kr 3 hours") are allowed under QUESTIONS 16.
5. **Commands:** "Ask Rahul to return my 500 by next Friday", "Ask Rahul for 500 tomorrow morning", "Tell Rahul to send 500 by tonight", "Rahul se 500 wapas lo" and "Load my metro card" are allowed. New false refusals: "Request 2 seats at the restaurant", "Request for 2 tickets", "Send them 10", "Give me 5", "pay attention 2". These are acceptable under "when unsure: refuse", but a restaurant booking being refused will surprise users. Consider requiring the amount to end the command for `request (for |of )?\d`.
6. **Q32 consistency:** Follow asks, but YouTube **Subscribe**, "Join group" and "Join channel" are ordinary taps. Either add them, or say in QUESTIONS 32 why not.
7. CVV leftovers: "c.v.v 123" and "cvv is 1-2-3".

## Questions for the owner (product decisions only)
- QUESTIONS 31–32 are still provisional. On 32: should Subscribe and Join (group / channel) be treated like Follow (always ask)?

## Commands run and results
- `git pull`: head 30b11b7. Commits 7436be6 and 33d3a42 are `[native]`; fef3a23 and 30b11b7 are `[ota]`.
- `npx tsc --noEmit`: exit 0. `npm run lint`: exit 0.
- `npm test` (GEMINI_API_KEY set): **2171/2171**, exit 0 (harness includes U1–U7).
- `CI=1 npm run test:web`: **88/88**.
- `npm run test:db`: all checks passed (debug_reports 7/7, m1, m3, m7, m8, m9).
- `npm run prebuild:android` + `./gradlew :seedha-agent:testDebugUnitTest --rerun-tasks`: BUILD SUCCESSFUL, **93/93**.
- Parity probe: I compiled `guard/*.kt` + `screen/*.kt` (kotlin-compiler-embeddable 2.2.10) into a scratch directory and ran 305 new and 301 round-1 probes through both layers (taps with the app's package, typing, money, commands). **0 differences.** Every gap above exists in both layers.
- Docs: `safety.md`, `agent.md`, DECISIONS, QUESTIONS 31–32, TRACEABILITY and STATUS are updated and match the code.
