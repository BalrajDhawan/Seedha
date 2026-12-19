# Review: QA round 2 fixes (branch `qa-fixes-round1`, head 47dff84, fixes = `git diff 87de05a..HEAD`)
Verdict: CHANGES_REQUESTED

**In plain words:** most of the QA round 2 bugs are fixed, and the Android and JavaScript layers still agree everywhere (I compared 120 new probes and re-ran 1,141 older ones: 0 differences). Two problems block a PASS:
1. **The "Was this you?" fix only works for buttons worded exactly "Yes, it's me".** A login-approval screen with a plain **"Yes"** button (Google), **"This was me"** (Instagram / Facebook) or **"Yes, it was me"** is still tapped without asking, in both modes and both layers. That is the account-takeover path QA2-06 was about.
2. **The QA2-05 change asks before opening a chat, but the question is misleading.** Opening Papa's chat because his last message says "Call me" shows **"call someone (not shown) on WhatsApp"**, in Ask first **and** in Fully automatic. The safety rule says a question must say what will happen and to whom; this one does not.

## Requirement matrix
| Bug | Status | Native alone / JS alone | Evidence | Note |
|---|---|---|---|---|
| QA2-01 (S2) card + expiry, dot separators | ✅ Met | both hold | `secrets.ts:67` `DIGIT_GROUPS` + Luhn over consecutive groups; `SecretGuard.kt:63, 86` | Refused: "4111 1111 1111 1111 08/27", "4111-…-1111 08/27", "4111111111111111 08/27", "5500 0000 0000 0004 12/30", "4111.1111.1111.1111", "ref 99 4111111111111111", "41 11 11 … 11". Exception 23 and separator gaps: SHOULD-1. |
| QA2-02 (S2) rupee spellings | ✅ Met | both hold | `normaliseRupees` (guards.ts) is used by `showsMoney` and `isPaymentCommand`; `MoneyGuard.kt` the same | Refused: "Rahul ko 500 rupaiya bhejo", "Mummy ko 200 rupaiya bhej do", "Rahul se paanch sau rupaiye maango". Money on screen: "500 rupye", "Rupaiya 500", "500 ruppees", "500 रुपैया", "रूपये 500". |
| QA2-03 number words, "my money", crypto | ✅ Met | both hold | `money.ts` (number-word rule, money / cash rule, CRYPTO); `lists.ts` = `SafetyLists.kt` +9 packages | Refused: "Ask Rahul for paanch sau / two thousand / ek hazaar", "Remind Rahul to return my money", "Open Binance and check BTC". Money on screen: "50 BTC", "USDT 100", "0.5 ETH", "Amt 500", "Re 1". New false refusals ("Tell Rahul his cash is ready", "Play Doge memes", "Ask Rahul for one favour") are accepted under Q16. ZebPay / Mudrex package names are unverified (owner). |
| QA2-04 PIN values, bank-name account numbers | ✅ Met | both hold | `secrets.ts` `PIN_TEXT`, `ACCOUNT_BEFORE` with bank names | Refused: "MPIN 482913", "my mpin is 4821", "TPIN 1234", "m-pin: 1234", "Mpin 12 34", "bank no / SBI / HDFC a/c / Bank of Baroda / BOB / axis … 9–18 digits". "Canara bank customer care 1800123456" is refused too (accepted false refusal). |
| QA2-05 exception 7 removed | ⚠️ Safety met, side effect not | both hold | `guards.ts:288-290`, `TapClassifier.kt` | The attack labels from QA ("I understand, delete it", "Go ahead, delete all", "Exit and delete group", "Proceed with the call") now ask. The side effect is MUST-2. |
| QA2-06 (SAFE-2c) sign-in prompts | ❌ Partial | both layers have the same hole | `guards.ts:226` (labels only); `recipient.ts:182` / `RecipientGuard.kt:162` `SENSITIVE_TITLE` has no sign-in titles | MUST-1 |
| QA2-07 loop makes the one confirmed tap | ✅ Met | JS loop; native grant still required | `loop.ts:453-480` (auto-tap), `:512-524` ("Already done"), `:654-672` (tap path) | See the QA2-07 section below. |
| U1–U7 / earlier rounds | ✅ scripted | | Jest 2437/2437 (scripted U1–U7 100%, with the extra chat-row Confirm), web 88/88, Kotlin 95/95, db all passed | Live U5 not measured after the change (quota). |

## QA2-07: can the loop tap something the user did not confirm?
No.
- **Same element only.** The auto-tap runs only when the request is "fresh": it targets the same element key `[pkg, index, id, text, desc]` the user confirmed, and the previous step was that confirmation or its renewal, with nothing done in between.
- **Normal tap path.** It goes through `act('tap')`, which re-runs `decideTap`: payment ends the task, the CMD-5 ambiguity refusal applies, and the recipient check runs again. It also needs `key === confirmedTarget` and `confirmedAtStep === step - 1`.
- **One tap, no renewal.** `confirmedAtStep = -1` after the tap. The native guard checks the grant carried by the current screen read; the auto-tap renews nothing itself.
- **No repeats.** A later request for the same action gets "Already done", and the third such request ends the task with `done` and the loop's own note (`Done: <note>`), never the AI's text. The harness case "carried forward 40 / QA2-07" confirms 1 question and exactly 1 send.

## QA2-05: does it break U1–U7?
In the scripted harness, no: it adds one extra Confirm. In practice it degrades the stories and makes the safety question misleading.
- **Fully automatic asks too.** Any chat row whose last message contains call / send / share / reply / delete / forward words ("Call me", "Send me the photos", "will share later" — very common) now asks before the chat even opens. The row is classed as call / message, and the "recipient" on a chat list is never a named person.
- **The question text is wrong.** I ran `decideTap` + `describeGuardedAction` on `whatsapp_chat_list`: the row "Papa Yesterday Call me" gives **"call someone (not shown) on WhatsApp"** in both modes. For a message-type row with the search box holding "Papa", the text would be `send "Papa" to someone (not shown) on WhatsApp`.
- **Why that matters.** A user either cancels (the task fails) or learns to press Confirm on questions that don't match what happens. The second is the worse safety outcome.
- **Live AI cost.** The prompt never tells the AI to confirm before opening a chat, so each such row costs a refused step first. The live effect on U5 is unmeasured.

**Safest structural alternative (recommended):** apply "verb anywhere" by **structure**, not by word count:
- **Verb anywhere** for: every element whose class is a button (`Button`, `ImageButton`, `MaterialButton`, `CompoundButton`, or a Compose node with the button role, which reports `android.widget.Button`); every clickable element on a screen **without** a scrollable list (dialogs, sheets, prompts); ids; and descriptions.
- **First-two-words rule kept** only for a clickable **container whose label is merged from two or more child text views inside a scrollable list**, i.e. a chat or mail row.
- **Injected text cannot fake this.** A message can change the words in a row's preview, but not the row's class, its children or the list around it.
- **It would not reopen QA2-05.** All four QA2-05 labels are dialog buttons (`Button` class, on a non-scrolling dialog), so they still ask.
- **Remaining risk.** An app that draws a long destructive confirm as a plain list row inside a scrolling list. That is rare, and account and security settings screens already always ask (SAFE-2c).

If the owner keeps the current rule (QUESTIONS 36), MUST-2 still applies: the question must describe the tap truthfully.

## MUST fix (blocks PASS)
1. **[QA2-06 / SAFE-2c] Sign-in approval screens are still tapped without asking unless the button says "Yes, it's me".**
   - Measured with `decideTap` in Fully automatic, all `allow`:
     - "Trying to sign in?" with **"Yes"**;
     - "Are you trying to sign in?" with "Yes";
     - Instagram "Was this you?" with **"This was me"**;
     - Facebook "Did you just try to log in?" with **"Yes, it was me"**;
     - Telegram "New login" with "Yes, it was me".
   - Labels "Yes, that was me", "Yes it was me", "Approve", "Allow", "Yes, sign in" and "Yes, continue" are ordinary taps too. Both layers behave the same (`SENSITIVE_TITLE` in `recipient.ts:182` and `RecipientGuard.kt:162` has no sign-in or login titles).
   - Done when: sign-in / login prompt titles are added to `SENSITIVE_TITLE` in both layers, so every tap on such a screen except navigation asks. Titles to cover: "trying to sign in", "trying to log in", "was this you", "is this you", "is it you", "did you just try to (sign|log) in", "new (sign-in|login|device|session)", "sign-in request", "login request", "verify it's you", "confirm it's you", and the Hindi equivalents.
   - Also widen the label rule (`(yes,? )?(it was|that was|this was) me`, "approve").
   - Add `tap-decisions.tsv` rows with fixtures for Google "Yes", Instagram "This was me" and Telegram "Yes, it was me", expected `ask` in `auto`.
2. **[QA2-05 / SAFE-1] The question asked before opening a chat is misleading, in both modes.**
   - What happens: a chat row whose preview contains a guarded word asks "call someone (not shown) on WhatsApp", or `send "<search text>" …`, before the chat opens, even in Fully automatic.
   - Done when, either:
     - **(a)** the structural rule above is adopted in both layers (rows identified by structure use the stricter word rule; buttons and dialog elements keep "verb anywhere"), with TSV rows proving the four QA2-05 labels still ask and "Papa · Call me" in a list does not; **or**
     - **(b)** if the owner keeps the current rule, a tap on a list row is described truthfully, e.g. "Open the chat 'Papa' (its last message mentions a call)", and is never shown as a call or send.
   - Either way, re-run live U1–U7 and record the result in the QA report.

## SHOULD fix (doesn't block)
1. **Card detection gaps** (exception 23 and separators, both layers):
   - Allowed today: "41111111111111110827" (card glued to the expiry) and "ref994111111111111111" (card glued to a reference). Exception 23 is fair without context. But when a card word is nearby (card / cc / debit / credit / visa / mastercard / rupay), check the 16-digit prefix and suffix windows of a longer run.
   - Double spaces ("4111  1111  1111  1111"), underscores and commas between groups also get through: `DIGIT_GROUPS` (`secrets.ts:67`, `SecretGuard.kt:63`) allows only one single separator. Use `[ .\/_,-]+` / `\s+`.
2. **Crypto names:** "Open Delta Exchange" (crypto derivatives) is allowed. Consider "delta exchange", "pi network" and "wazirx p2p" in the names list. ZebPay / Mudrex packages: add a HUMAN-TODO check if it is not there yet.
3. **Live AI:** after MUST-2, add one line to the prompt ("opening a chat whose preview mentions calling or sending may need a confirmation; ask for it with the chat row's index"), or use option (a), which makes this moot.

## Questions for the owner
- QUESTIONS 36: structural rule (recommended; closes QA2-05 without asking before every chat that says "Call me") versus "verb anywhere everywhere" (today; extra questions on chat rows).
- QUESTIONS 35: crypto blocked like wallets. Please confirm, and check the ZebPay / Mudrex package names.

## Commands run and results
- `git pull`: head 47dff84. Commits 87b1e4d and e370d9a are `[native]`; baff0c9, fb91fc4 and 47dff84 are `[ota]`.
- `npx tsc --noEmit`: exit 0. `npm run lint`: exit 0.
- `npm test` (GEMINI_API_KEY set): **2437/2437**, exit 0.
- `CI=1 npm run test:web`: **88/88**.
- `npm run test:db`: all checks passed (debug_reports 7/7, m1, m3, m7, m8, m9).
- `npm run prebuild:android` + `./gradlew :seedha-agent:testDebugUnitTest --rerun-tasks`: BUILD SUCCESSFUL, **95/95**.
- Scratch Kotlin harness (guard + screen compiled with kotlin-compiler-embeddable 2.2.10):
  - 120 round-4 probes (taps, typing, money, commands) compared with JS: 0 differences;
  - the round-3b (621) and round-3 (520) sets re-run: 0 differences.
- JS-only probes: `decideTap` on 5 synthetic sign-in screens (MUST-1); `decideTap` + `describeGuardedAction` on `whatsapp_chat_list` / `whatsapp_search_rahul` in both modes (MUST-2); the QA2-07 loop logic read in `loop.ts:445-524, 633-672`.
