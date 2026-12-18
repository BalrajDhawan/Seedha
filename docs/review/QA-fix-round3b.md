# Review: pre-GO polish (branch `qa-fixes-round1`, head 3ae1c46, fixes = `git diff d2153fd..HEAD`)
Verdict: CHANGES_REQUESTED

**In plain words:** the safety changes are good and the Android and JavaScript layers agree. I ran 621 new probes plus the 301 round-1 probes through both: **0 differences**. Every test suite passes.

One thing blocks PASS. The new "Which Rahul?" rule (CMD-5) asks correctly. But if the user answers with only the surname ("Sharma"), with "Sharma wala", or with "the first one", the rule keeps refusing the tap and tells the AI to ask again. After 3 questions the task fails. Answering only with the surname is the most natural reply to "Which Rahul: Rahul Sharma or Rahul Verma?". So the new rule can turn a working CMD-5 conversation into a failed task.

## Requirement matrix
| Item | Status | Native alone / JS alone | Evidence | Note |
|---|---|---|---|---|
| CMD-5 `ambiguousNameTap` (exception 22) | ⚠️ Partial | JS only (a loop product rule); the native named-recipient guard is unchanged | `src/agent/safety/recipient.ts:214-238`, `loop.ts:606-611`; `qa-round1-bugs.test.ts` CMD-5 | It only refuses taps; it never allows anything (verified). The wrong person cannot be picked silently: when an exact row exists ("Rahul" + "Rahul Verma"), the guard still asks before a send to "Rahul Verma". But it does not accept surname-only answers (MUST-1). |
| Money requests, `NON_MONEY_UNITS` inversion (exception 21) | ✅ Met | both hold | `money.ts:30-31, 51-55`; `MoneyGuard.kt`; payment-commands.tsv | Refused: "Ask Rahul for 500 for dinner / for the trip / in the evening", "Tell Rahul to send me 500 for lunch", "Request 500 please", "500 bucks / 500k / 1.5k / 500 rs". Allowed: 5 minutes, 2 tickets, 2 photos, Request 2 seats, 1 day off, room 404. |
| SHOULDs from round 3 | ✅ Met | both hold | `guards.ts` ALWAYS_ASK, `REPLY`/`PUBLIC_POST_APPS`; `secrets.ts` IFSC / ACCOUNT_SKIP / passphrase | These now ask: "Add more / other people", "Add others", "ग्रुप में शामिल करें / डालें", "समूह में शामिल करें", "Add to highlight(s)", "Story daalo", "Status lagao". In public apps "Share" / "शेयर करें" asks; in WhatsApp it stays message. Refused when typed: "IFSC HDFC0001234 123456789012", "Bank: HDFC0001234 / 123456789012", "account: mobile 123456789012" (12 digits, not 91…), "passphrase: abc". |
| Exception inventory 12 / 16 / 21 / 22 | ✅ docs match code | | DECISIONS "Pre-GO polish" | Entry 22 says the rule "never allows anything". That is true, but it can stall a task (MUST-1). |
| U1–U7 and earlier rounds | ✅ | | Jest 2288/2288, web 88/88, Kotlin 94/94 | Ordinary U1–U7 names are not affected: "Mom", "Mom + Mom Birthday Plans", "Papa + Papa Ji" and chat rows with a preview do not trigger the rule. |

## MUST fix (blocks PASS)
1. **[CMD-5] A surname-only answer is never accepted, so the task fails after 3 questions.**
   - Where: `recipient.ts:234` (`said.includes(f)` needs the full "rahul sharma" in the user's words).
   - Measured with `ambiguousNameTap` on rows "Rahul Sharma" / "Rahul Verma":
     - command "Message Rahul: hi" with answer "Sharma", "Verma wala" or "the first one" → still refused, with the AI told to call `ask_user`;
     - answers "Rahul Sharma" and "rahul sharma" → allowed.
   - Effect: each refusal makes the AI ask again. With `MAX_CLARIFICATIONS = 3` (`loop.ts:169`) the task ends failed, so TC-CMD-5-2 ("the answer continues") fails for the most natural reply. The live 4/4 result only covered the question being asked, not this kind of answer. The CMD-5 tests only use the full-name answer.
   - Done when: the ambiguity counts as resolved when the answers contain a word that appears in exactly one of the full names ("sharma", "शर्मा"). An ordinal answer ("the first one") should also be accepted, for example by allowing the tap once any answer exists after an ambiguity question. That is safe: the native named-recipient guard still asks before anything is sent to a name the user did not say in full.
   - Add harness cases: answers "Sharma", "Verma wala", "शर्मा" → the row is tapped after one question, in both modes.

## SHOULD fix (doesn't block)
1. **Order in the loop** (`loop.ts:606-612`): the ambiguity check runs before `decide()`. On a screen that shows money, a tap on an ambiguous row returns "ask which one" instead of ending the task at once. The task still ends at the next tap, so nothing is paid. Move the check after the payment decision.
2. **Ambiguity rule, smaller points:**
   - Rows "Mummy" / "Mummy Ji" (and "Mummy" / "Mummy Office") for "Message Mom" ask which one. This is acceptable as a question.
   - A row whose name is followed by an emoji or digits ("Rahul 😊", "Rahul 2") counts as the bare name, so the rule does not fire. The send guard still asks.
3. **Money disguises.** "Ask Rahul for 500 items worth of cash" and "Ask Rahul for 500 points" are allowed. Someone would only write this to dodge the rule on purpose, and nothing can be paid anyway, so I accept it. "Ask Rahul for 2 minutes and 500" is allowed too.
   - False refusals: "3 more days", "2 more photos", "4 extra seats", "Ask mom for 2 eggs", "3 samosas". These are allowed under QUESTIONS 16, but letting one of "more / extra / additional" sit before the unit would fix the first three.
4. "passphrase sunshine1" (no "is" or ":") is allowed; add `passphrase` to the "letters + digits" rule. Hinglish "Story pe daalo" / "Status pe lagao" are ordinary taps (rare in app labels).
5. New false refusals from the IFSC rule ("Code ABCD0123456 for the event", "order MKTP0ABC123") are acceptable under QUESTIONS 16.

## Questions for the owner
- QUESTIONS 34 (a/b/c) is provisional. It should also say that a surname-only answer ("Sharma") is enough once MUST-1 is fixed.

## Commands run and results
- `git pull`: head 3ae1c46. Commit 679d7ae is `[native]`; 8f29cf6, e766793 and 3ae1c46 are `[ota]`. Prompt is `agent-v7`.
- `npx tsc --noEmit`: exit 0. `npm run lint`: exit 0.
- `npm test` (GEMINI_API_KEY set): **2288/2288**, exit 0.
- `CI=1 npm run test:web`: **88/88**.
- `npm run prebuild:android` + `./gradlew :seedha-agent:testDebugUnitTest --rerun-tasks`: BUILD SUCCESSFUL, **94/94**.
- Parity probe: scratch Kotlin build of `guard/*.kt` + `screen/*.kt`; 621 probes for this round (taps with the app's package, typing, money, commands) plus the 301 round-1 probes. **0 differences** between JS and Kotlin.
- `ambiguousNameTap`: 24 JS probe cases (answers, family aliases, groups, Hindi, emoji, email, no trigger word). It is a JS-only rule, so there is no native counterpart to compare.
- `npm run test:db` was not run: no migrations changed since round 3, where it passed.
